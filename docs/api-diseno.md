# Diseño de la API: convenciones y contrato

Es el "design system" del backend: las reglas que hacen que cada respuesta se lea igual, se pueda
probar y no engañe. Cada regla de esta página la verifica un test (la tabla del final dice cuál).

## Principios

1. **Cada número tiene fuente y fecha.** Todo indicador trae `fuente` (nombre, URL, licencia, fecha del dato).
2. **Cada límite se dice.** Si un dato es aproximado, viejo o preliminar, el indicador trae una advertencia con un código estable y una frase para mostrar.
3. **La unidad va en el nombre.** `radioMetros`, `distanciaMetros`; nada de `distancia: 300`.
4. **Los errores tienen siempre la misma forma.** `{ "codigo", "mensaje" }`, con un catálogo cerrado de códigos.
5. **Lo interno no sale.** Un error inesperado devuelve un mensaje genérico; el detalle queda en el log del servidor.
6. **Se puede cambiar cada pieza.** El dominio no conoce HTTP, ni SQL, ni USIG.

## Arquitectura

```mermaid
flowchart LR
    Persona["Navegador / cliente"] -->|"GET /v1/informe"| HTTP["NestJS<br/>controladores y filtro de errores"]
    HTTP --> Servicio["InformeService<br/>caché 1 h"]
    Servicio -->|"puerto Geocodificador"| USIG["AdaptadorUsig<br/>caché 24 h · cola · timeout"]
    Servicio -->|"puerto ConsultasCiudad"| PostGIS["AdaptadorPostgis<br/>SQL esférico"]
    Servicio -.->|"mismo informe"| Memoria["AdaptadorMemoria<br/>referencia en el dominio"]
    PostGIS --> DB[("PostgreSQL + PostGIS")]
    Carga["Carga repetible<br/>CSV · GeoJSON · WKT"] -->|"transacción + totales verificados"| DB
    subgraph Dominio["packages/dominio (TypeScript puro)"]
        Servicio
        Memoria
    end
```

- El adaptador PostGIS y el de memoria tienen que dar **el mismo informe**: lo comprueba un test de paridad con datos sintéticos de semilla fija.
- La carga aborta y deshace todo si los totales no coinciden con lo verificado en `docs/fuentes.md`.

## Endpoints

| Método y ruta | Qué devuelve |
|---|---|
| `GET /v1/informe?direccion=…&radio=300` | El informe. `radio` es opcional: uno de 150, 200, 250, 300, 350, 400, 450 o 500 (metros). |
| `GET /v1/informe?lat=…&lon=…&radio=300` | El informe de un punto del mapa (v1.1, aditivo: no cambia nada de lo anterior). |
| `GET /v1/fuentes` | Cada fuente con licencia, fecha del dato y totales de la última carga. |
| `GET /v1/salud` | `{ "estado", "base" }`. 503 si la base no responde. |
| `GET /docs` | Documentación interactiva (OpenAPI). `GET /docs-json` trae el JSON. |

## Forma del informe

```jsonc
{
  "direccion": "CORRIENTES AV. 1234, CABA",        // normalizada por USIG
  "centro": { "lat": -34.603939, "lon": -58.384222 },
  "radioMetros": 300,
  "ventana": { "desde": "2025-01-01", "hasta": "2025-12-31" },
  "generadoEn": "2026-12-08T15:00:00.000Z",
  "indicadores": {
    "delitos":      { "conteo", "universo", "comparacion", "texto", "advertencias", "fuente" },
    "ruido":        { "conteo", "universo", "comparacion", "texto", "advertencias", "fuente" },
    "inundaciones": { "resultado", "texto", "advertencias", "fuente" },
    "subte":        { "estaciones", "texto", "advertencias", "fuente" }
  },
  "advertencias": [],                               // por ejemplo RADIO_CORTADO_POR_LIMITE
  "atribucion": "Datos: Gobierno de la Ciudad de Buenos Aires, BA Data. …"
}
```

- Porcentajes de 0 a 100 con un decimal. Fechas ISO 8601. Distancias en metros.
- `comparacion` es `null` si no hay grilla para ese radio. `banda` es `null` cuando el conteo es 0: en ese caso no se califica.
- `texto` es la frase lista para mostrar. La web no arma frases propias: así no puede contradecir al dominio.

## Catálogo de errores

| Código | HTTP | Cuándo |
|---|---|---|
| `PARAMETRO_INVALIDO` | 400 | Falta `direccion`, está vacía, es un array o pasa de 200 caracteres. |
| `RADIO_INVALIDO` | 400 | `radio` no es uno de los permitidos. |
| `DIRECCION_NO_ENCONTRADA` | 404 | USIG no encuentra la dirección. |
| `DIRECCION_FUERA_DE_CABA` | 422 | La dirección no es de la Ciudad. |
| `LIMITE_DE_USO_EXCEDIDO` | 429 | Más de 20 pedidos por minuto desde la misma IP. |
| `RUTA_NO_ENCONTRADA` | 404 | La ruta no existe. |
| `ERROR_INTERNO` | 500 | Cualquier falla no prevista. Mensaje genérico. |
| `GEOCODIFICADOR_NO_DISPONIBLE` | 503 | USIG caído, tiempo agotado, cola llena o tope por minuto. |

## Catálogo de advertencias

| Código | Qué avisa |
|---|---|
| `UBICACION_APROXIMADA` | Los hechos de delitos están georreferenciados de forma aproximada (muchos comparten el mismo punto). |
| `DATOS_2025_EN_REVISION` | El recurso oficial de 2025 figura "en revisión luego de una detección de errores". |
| `SIN_COMPARACION_ANUAL` | No se compara con otros años: Robo y Hurto caen 27% y 21% de 2024 a 2025 sin explicación confirmada. |
| `DATO_2019` | El relevamiento de anegamiento es de 2019. |
| `RADIO_CORTADO_POR_LIMITE` | Parte del radio queda fuera de la Ciudad y el conteo puede ser menor. |

## Reglas de redacción de los textos

Nunca: "tendencia", "aumentó", "bajó", "peligrosa", "segura", "tranquila", "riesgo de inundación", ni la palabra "alto" suelta. Los reclamos de ruido siempre dicen "refleja cuánto se reclama, no cuánto ruido hay". Los delitos siempre dicen "ubicación aproximada" y "datos 2025 preliminares".

## Seguridad y uso responsable

| Qué | Cómo |
|---|---|
| Límite de uso | 20 pedidos por minuto por IP (los clientes IPv6 cuentan por /64), con `Retry-After`. Guardia propia: `@nestjs/throttler` es CommonJS y carga una segunda copia del `@nestjs/core` solo-ESM, por lo que su guardia no encontraba `Reflector` al correr con `tsx`. `TRUST_PROXY` (cantidad de proxies, entero; un valor inválido frena el arranque) para leer bien la IP detrás de un proxy. |
| USIG | URL fija, tiempo de espera de 5 s, sin redirecciones, tope de 1 MB, máximo 2 consultas simultáneas y 60 por minuto en total (cuentan solo las que salen a la red). Caché de 24 h acotada; las direcciones inexistentes se recuerdan 5 min; una caída no se recuerda. La respuesta se valida: nada de coordenadas vacías ni fuera de la Ciudad. |
| SQL | Solo parámetros `$n`; ningún texto del usuario llega a la consulta. Las distancias son sobre la esfera para coincidir con el dominio. |
| CORS | `CORS_ORIGINS` (lista). Vacío deniega todo; nunca `*`. |
| Salud y errores | No devuelven rutas, hashes ni textos de excepciones. `/v1/salud` no cuenta para el límite, pero consulta la base como mucho una vez cada 5 s y corta a los 3 s. |
| Base de datos | El pool de `pg` tiene manejador de errores, tiempo de conexión y de consulta acotados. |
| Cabeceras | `X-Content-Type-Options: nosniff`; sin `X-Powered-By`. |
| Configuración | Solo variables de entorno: `DATABASE_URL`, `PORT`, `CORS_ORIGINS`, `TRUST_PROXY`. |

## Qué test verifica cada regla

| Regla | Test |
|---|---|
| El informe cumple el contrato (tipos, claves, enums, sin claves de más) | `http.test.ts`: "devuelve el informe, con la forma que promete el contrato" |
| Todos los códigos de error están en el OpenAPI | `http.test.ts`: "el OpenAPI generado describe los endpoints…" |
| Errores con la misma forma y sin filtrar texto interno | `http.test.ts`: "errores del geocodificador" |
| PostGIS y memoria dan el mismo informe | `paridad.test.ts` |
| La carga aborta y deshace si la fuente cambió | `carga.test.ts`: "si la verificación falla…" (rollback) y `endurecimiento.test.ts`: "verificarExpectativas" (lista cada diferencia) |
| La carga es idempotente | `carga.test.ts`: "es idempotente…" |
| Nada del usuario entra al SQL | `carga.test.ts`: "el adaptador solo manda números como parámetros…" y `endurecimiento.test.ts`: "un texto con SQL llega … como parámetros" (el informe sí consulta la base) |
| USIG: caché, cola, tope por minuto, timeout, redirecciones, tamaño, coordenadas inválidas | `usig.test.ts` y `consultas.test.ts` (dominio) |
| Límite de uso, IPv6 y `TRUST_PROXY` | `http.test.ts`: "límite de uso", `limite-de-uso.test.ts` y `endurecimiento.test.ts` |
| Los códigos de error y advertencia de esta página son los del código; el ejemplo real cumple el contrato | `endurecimiento.test.ts`: "el contrato y la documentación dicen lo mismo que el código" |
| CORS cerrado por defecto | `http.test.ts`: "CORS" |
| Frases del informe | `informe.test.ts` (dominio) y `http.test.ts` |

## Consulta por punto (2026-12-22)

`GET /v1/informe` acepta, en lugar de `direccion`, un par `lat` y `lon`. Es un cambio **aditivo** del contrato: la forma del informe no cambia.

| Regla | Detalle |
|---|---|
| Una cosa o la otra | `direccion`, o `lat` y `lon` juntos. Las dos cosas, o solo una de las dos coordenadas, es `400 PARAMETRO_INVALIDO`. |
| Formato | Decimales simples (`-34.60371`): sin notación científica, sin `NaN`, sin espacios, sin repetir el parámetro. |
| Cerca de la Ciudad | Más de 0,02° (~2 km) fuera del rectángulo de la Ciudad es `422 DIRECCION_FUERA_DE_CABA` sin tocar la base (atrapa lat y lon al revés y el (0, 0)). |
| Dentro del límite real | Un punto cerca pero afuera (Vicente López, el río, Avellaneda) es `422 DIRECCION_FUERA_DE_CABA`: se comprueba con el mismo límite de las 15 comunas, como un círculo de radio 0 (`circuloCompleto(punto, 0)`, verdadero solo si el punto está estrictamente adentro). |
| Redondeo | A 5 decimales (~1 m). El informe devuelve el punto ya redondeado en `centro`; dos pedidos casi iguales comparten caché. |
| Sin geocodificador | No se llama a USIG: el límite de 20 pedidos por minuto sigue valiendo, pero no se depende de un servicio externo. |
| `direccion` del informe | `Punto elegido en el mapa (-34.60371, -58.38156)`: no se inventa una dirección. |
| Caché | Igual que por dirección: `Cache-Control` solo en las respuestas 200; los errores no se guardan. |

Los números de un punto son los mismos que los de la dirección que resuelve a ese punto (lo prueba un test). En un PostgreSQL real se prueba además que `circuloCompleto` con radio 0 distinga adentro de afuera (`postgres-real.test.ts`, en el CI).
