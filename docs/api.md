# API y carga de datos (etapa 3)

Estado: **v3**, implementada. Tras la verificación de la spec (v2) y la revisión independiente del código, esta versión describe lo que el código hace de verdad. Se apoya en `docs/fuentes.md` y `docs/dominio.md`.

## Objetivo

Servir el informe del dominio por HTTP sobre datos reales cargados en PostgreSQL con PostGIS, con una carga repetible que falle fuerte si una fuente cambia.

## Arquitectura (puertos y adaptadores)

```
HTTP (NestJS) ──> InformeService ──> ConsultasCiudad (puerto, en el dominio)
                        │                  ├── AdaptadorPostgis  (producción y CI: SQL con PostGIS)
                        │                  └── AdaptadorMemoria  (referencia: funciones puras del dominio)
                        └──> Geocodificador (puerto del dominio)
                                   └── AdaptadorUsig (HTTP, caché, cola global, timeout)
```

- `packages/dominio`: reglas y textos. Agrega el puerto `ConsultasCiudad`, la función pura `armarInforme` (sobre conteos ya calculados) y `informeDesdeConsultas`. `generarInforme` queda como referencia en memoria y comparte `armarInforme`.
- `apps/api`: NestJS 12 (solo ESM, igual que el repo). Módulos `informe`, `fuentes`, `salud`, `geocodificacion`, `persistencia`, `carga`.
- Los adaptadores PostGIS y Memoria tienen que dar **el mismo informe** con los mismos datos (test de paridad).
- Inyección con tokens explícitos (`@Inject`); sin `emitDecoratorMetadata`. En Swagger, `@ApiProperty({ type })` y `@ApiQuery({ schema })` siempre con tipo explícito. Validación de entrada a mano en el controlador (sin `ValidationPipe`).

## Modelo de datos (PostGIS, `geography(…,4326)`)

| Tabla | Contenido | Notas |
|---|---|---|
| `delito` | `fecha`, `tipo`, `subtipo`, `geom` | Los **6 tipos** con coordenada válida y dentro del límite (con tolerancia de 50 m): 130.421. Hoy la API usa solo los 4 por defecto (109.657); `incluirTipos` no se expone en la v1. |
| `reclamo_ruido` | `fecha`, `categoria`, `geom` | Ventana 2025, solo categorías de ruido, ubicados y dentro del límite: 3.900. |
| `sector_anegamiento` | `clasif`, `geom` (MultiPolygon) | 129 sectores, versión 2019. |
| `estacion_subte` | `nombre`, `linea`, `geom` | 90 estaciones. |
| `limite_caba` | `geom` (MultiPolygon) | Unión de las 15 comunas **sin anillos interiores**. |
| `grilla_ciudad` | `id`, `geom` | Puntos de la grilla (método abajo). |
| `grilla_conteo` | `punto_id`, `radio_m`, `delitos`, `ruido`, `circulo_completo` | 8 radios (150 a 500, de a 50). `delitos` cuenta solo los 4 tipos por defecto. |
| `carga_meta` | `fuente`, `bytes`, `sha256`, `filas`, `descartadas`, `cargado_en` | Alimenta `/v1/fuentes`. |

- Índices GiST sobre cada `geom`.
- Todo cálculo de distancia en SQL usa la **esfera** (`use_spheroid = false`). Con el esferoide por defecto, el conteo cambia en 731 de 3.000 puntos a 300 m.
- El radio de la Tierra del dominio pasa a **6371008.7714 m**, el de PostGIS en la esfera. Medido en 10.000 pares: diferencia máxima 2,7 µm y 0 discrepancias de `<=` en 80.000 comparaciones.

## Límite de CABA

- Fuente: Comunas, https://data.buenosaires.gob.ar/dataset/comunas, GeoJSON, CC-BY-2.5-AR. Unión de las 15 comunas: 204,4 km² (esferoide; 203,95 km² sobre la esfera).
- La unión trae 162 anillos interiores menores a 2 m² (astillas entre comunas): se descartan los de menos de 1.000 m², para que no cuenten como costa. Un anillo de 1.000 m² o más se conserva como hueco real.
- **Dos semánticas separadas** en el dominio (`Limite`):
  - Descarte de puntos: dentro del polígono **o a 50 m o menos del borde**. Con esa tolerancia entran 22 delitos (máximo 28,85 m del borde; 6 de los 4 tipos) y 1 reclamo de ruido (0,79 m). Sin tolerancia las descartadas serían 2.804 y 1.681 en lugar de 2.782 y 1.675.
  - Círculo completo: la distancia de la dirección al borde es **estrictamente mayor** que el radio, sin tolerancia. Es el mismo criterio en SQL (`NOT ST_DWithin`) y en el dominio.
- Descarte en la carga masiva: lo hace el dominio en JavaScript (`ubicacionValida`: ray casting y distancia al borde en un plano local), la misma función que usa el adaptador de memoria; así la regla vive en un solo lugar. Sobre los archivos reales da los totales verificados en SQL (22 delitos y 1 reclamo aceptados por la tolerancia). `ST_Covers` sobre `geometry` plana se usa solo para saber si el centro de una dirección está adentro (`circuloCompleto`).
- **[I]** Que el polígono sea el límite legal exacto no se contrastó con el catastral.

## Grilla del percentil

- Método (fijo, para que sea reproducible): puntos en múltiplos de 250 m del plano Gauss-Krüger de CABA (`planoALonLat`), que caen dentro del límite.
- Medido: 3.268 puntos dentro. Con círculo completo: 3.081 (150 m), 2.927 (300 m) y 2.733 (500 m). A 500 m se corta el 16% de los puntos.
- Los tests afirman estos totales con un margen de ±1%.
- La grilla solo incluye, para cada radio, los puntos con `circulo_completo`.
- Si el círculo de la dirección se corta, la comparación igual se hace contra la grilla de círculos completos, el conteo no se ajusta y se devuelve `RADIO_CORTADO_POR_LIMITE` con su texto.

## Carga de datos repetible

1. `npm run datos:descargar`: baja los archivos a `datos/` (ignorada por git), con reintentos ante 503 y espera entre intentos, sin descargas en paralelo. Guarda `bytes` y `sha256`.
2. `npm run datos:cargar`: borra y recarga las tablas, genera la grilla, calcula los conteos por radio y guarda los totales por fuente, todo en una transacción (la unión de comunas se calcula antes, en una transacción aparte sobre una tabla temporal). Si algo falla o no coincide con lo esperado, se deshace todo.
3. **Expectativas**: la carga aborta si los totales no coinciden. Si una fuente se actualiza, falla con "la fuente cambió; revisá docs/fuentes.md" en lugar de cargar en silencio.

| Control | Esperado |
|---|---|
| Delitos 2025, archivo | 133.203 filas |
| Delitos cargados (6 tipos) | 130.421 (2.782 descartadas) |
| Delitos de los 4 tipos por defecto | 109.657 (1.675 descartadas; 111.332 filas) |
| Reclamos de ruido 2025 | 3.915 filas, 15 sin ubicación, 3.900 cargados |
| Sectores de anegamiento | 129 (114 críticos, 15 a monitorear) |
| Estaciones de subte | 90 |
| Comunas | 15, unión sin anillos interiores |
| Grilla | 3.268 puntos; 3.081 / 2.927 / 2.733 con círculo completo a 150 / 300 / 500 m (±1%) |

- Idempotente: correrla dos veces da el mismo estado y los mismos conteos.
- El cargador usa el normalizador del dominio y no depende de que el encoding se lea bien.

## Endpoints (versión `v1`)

| Método y ruta | Qué hace |
|---|---|
| `GET /v1/informe?direccion=…&radio=300` | Resuelve la dirección y devuelve el informe. `radio` opcional, múltiplo de 50 entre 150 y 500. |
| `GET /v1/informe?lat=-34.60371&lon=-58.38156&radio=300` | El informe de un punto elegido en el mapa, sin geocodificar. Se manda `direccion` **o** `lat` y `lon`, nunca las dos. |
| `GET /v1/fuentes` | Fuentes con licencia, fecha del dato y totales de la última carga (`filas`, `descartadas`, `cargadoEn`). Sin rutas locales ni mensajes internos. |
| `GET /v1/salud` | `{ estado: "ok" \| "caido" }` y estado de la base, sin texto de excepciones. |
| `GET /docs` | OpenAPI (Swagger UI). |

**Errores** `{ codigo, mensaje }`:

| Código | HTTP | Cuándo |
|---|---|---|
| `PARAMETRO_INVALIDO` | 400 | Falta `direccion`, está vacía, es un array o pasa de 200 caracteres. |
| `RADIO_INVALIDO` | 400 | `radio` no es uno de 150, 200 … 500. |
| `DIRECCION_NO_ENCONTRADA` | 404 | USIG no encuentra la dirección. |
| `DIRECCION_FUERA_DE_CABA` | 422 | La dirección no es de CABA. |
| `LIMITE_DE_USO_EXCEDIDO` | 429 | Más de 20 pedidos por minuto por IP. |
| `RUTA_NO_ENCONTRADA` | 404 | La ruta no existe. |
| `ERROR_INTERNO` | 500 | Cualquier error no previsto; el mensaje es genérico. |
| `GEOCODIFICADOR_NO_DISPONIBLE` | 503 | USIG caído, tiempo agotado o cola llena. |

- El filtro global convierte todo lo que no sea `ErrorDominio` en `ERROR_INTERNO`. El límite de uso lo aplica una guardia propia (`GuardiaLimiteDeUso`, ventana deslizante) y responde con `Retry-After`; no usa `@nestjs/throttler` (ver `docs/api-diseno.md`).
- **Límite de uso por IP:** 20 por minuto; los clientes IPv6 cuentan por /64. `TRUST_PROXY` es la cantidad de proxies delante (un entero) y un valor inválido (por ejemplo `true`) hace fallar el arranque: sin configurarlo, todos los clientes detrás de un proxy comparten una IP; con una cantidad de más se pueden falsificar los encabezados.
- **USIG**:
  - URL fija con `encodeURIComponent`, sin que el usuario elija host ni ruta.
  - `AbortSignal.timeout(5000)`, `redirect: 'error'` y tope de 1 MB de respuesta.
  - Cola global con concurrencia máxima 2 y tope de 60 por minuto; si se llena: `GEOCODIFICADOR_NO_DISPONIBLE`.
  - Consulta siempre con ", CABA". Se valida la respuesta: coordenadas vacías, nulas o fuera de la zona de la Ciudad no dan un punto; el `errorMessage` se limpia y se acota a 200 caracteres.
  - Una dirección inexistente se recuerda 5 minutos; una caída de USIG no se recuerda.
- **Caché:** LRU acotado (máximo 1.000 entradas): geocodificación 24 h, informe por (dirección normalizada, radio) 1 h. Las consultas simultáneas iguales comparten una sola ejecución.
- **CORS:** lista de orígenes por `CORS_ORIGINS`; vacío deniega todo, nunca `*`.
- **SQL:** solo parámetros `$n`, nunca texto del usuario en la consulta; test con direcciones del estilo `'; DROP TABLE --`.
- Configuración solo por variables de entorno (`DATABASE_URL`, `CORS_ORIGINS`, `PORT`, `TRUST_PROXY`). Sin secretos en el repo.

## Contrato de respuesta (el "design system" del backend)

Se documenta en `docs/api-diseno.md` y se prueba:
- Nombres en español y camelCase; la unidad va en el nombre (`distanciaMetros`, `radioMetros`); porcentajes en 0-100 con un decimal; fechas ISO 8601.
- Catálogo de códigos de error y de advertencia; un test verifica que cada código del dominio figure en el catálogo y en OpenAPI.
- Cada indicador trae `fuente`, `advertencias` y `texto`; el informe trae `generadoEn` y `atribucion`.
- Ejemplo de respuesta real y diagrama de puertos y adaptadores, para mostrar en el README.

## Plan de tests

1. **Paridad**: con datos sintéticos de semilla fija, `AdaptadorPostgis` (PGlite con PostGIS) y el adaptador de memoria dan el mismo informe. No hay test con un recorte real. Los casos de borde usan `r ± 1e-3 m`; nunca igualdad exacta. Los pares con `|d − r| < 1e-4` quedan fuera de la comparación.
2. **SQL**: conteos por radio, tipos por defecto, descarte con tolerancia, círculo completo, grilla y totales de grilla con margen.
3. **Carga**: parseo de los formatos de archivo (con casos adversos), expectativas que abortan, rollback, idempotencia, y aceptación contra los archivos reales solo si existe `DATOS_DIR` (se saltea sin esa variable).
4. **USIG**: respuestas simuladas (válida, vacía con `errorMessage`, ambigua, caída, tiempo agotado, redirección, respuesta enorme, coordenadas inválidas), caché, cola y tope. No hay test en vivo automatizado: la prueba con USIG real se hizo a mano.
5. **HTTP (e2e)** con geocodificador falso y base PGlite: cada código de error, validación de `radio` y `direccion`, límite de uso con `TRUST_PROXY`, CORS por defecto, forma de la respuesta, error interno sin filtrar texto.
6. **Contrato**: catálogo de errores y advertencias completo y OpenAPI generado coherente con el ejemplo.

## Fuera de alcance de la etapa 3

Web, mapa y despliegue (etapas 4 y 5). Autenticación. Series temporales. `incluirTipos` en la API. Actualización automática periódica de las fuentes.

## Decisiones abiertas

1. Hosting de la base (Neon con PostGIS, como en el proyecto anterior): se decide en la etapa 5.

## Registro del ciclo

- Ronda 1: verificador sobre v1: 11 cambios obligatorios (grilla contaminada por anillos de 2 m², "7 reclamos" era 1, semánticas de tolerancia y círculo, rendimiento del `ST_Covers`, paridad esférica, hardening de USIG, proxy y errores). Aplicados en v2.
- Ronda 2: revisión independiente del código: 10 hallazgos de severidad alta y media (pool de `pg` sin manejador de errores, coordenadas vacías de USIG convertidas en (0,0), IPv6 y `TRUST_PROXY`, contador de USIG, parser WKT, unión de comunas, ventana de fechas, salud sin tope, informes sin single-flight) y tests débiles. Corregidos en v3 con tests nuevos; se confirmó con mutaciones que ahora fallan.
- Sin verificar: `pg.ts` contra un PostgreSQL real (todo corre con PGlite) y la diferencia entre PGlite y el PostGIS de producción.
