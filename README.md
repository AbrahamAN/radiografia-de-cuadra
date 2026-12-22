# Radiografía de la cuadra

Abrís la web y ya tenés el mapa de la Ciudad de Buenos Aires. **Tocá un lugar, arrastrá el marcador o buscá una dirección** y mirá, en un solo informe, los **delitos registrados**, los **reclamos por ruido**, las **zonas de anegamiento** y el **subte más cercano**, y en el mapa **qué hay alrededor**: subte, carnicerías, verdulerías, panaderías, farmacias, supermercados y más, como pines con su icono. Cada número trae su fuente, su licencia y sus límites.

<p align="center">
  <img src="docs/capturas/inicio-claro.png" alt="Pantalla inicial: el mapa de la Ciudad de Buenos Aires con su contorno, el buscador de direcciones y seis ejemplos" width="760">
</p>
<p align="center">
  <img src="docs/capturas/informe-claro.png" alt="Informe de Av. Corrientes 1234: el mapa con el círculo de 300 metros y las tarjetas de indicadores a la izquierda" width="560">
  <img src="docs/capturas/telefono-claro.png" alt="La misma pantalla en un teléfono: buscador arriba, mapa y el informe debajo" width="180">
</p>

> **Qué es y qué no es.** Son conteos de datos abiertos del Gobierno de la Ciudad. No son una calificación de seguridad ni de la calidad de una zona, y la web no dice que una cuadra sea "peligrosa" o "tranquila".

**Probalo: https://radiografia-de-cuadra.vercel.app** · [Catálogo del sistema de diseño](https://radiografia-de-cuadra.vercel.app/sistema-de-diseno) · [Documentación de la API](https://radiografia-de-cuadra.vercel.app/docs)

Es un proyecto de portfolio de un desarrollador full-stack de Buenos Aires.

## Cómo se usa

- **Tocá el mapa** dentro del contorno de la Ciudad: aparece el informe de ese lugar. Con el botón «Elegir el centro del mapa» (o con el teclado) elegís lo que estás mirando.
- **Alquileres en la zona:** tres botones (ZonaProp, Argenprop, Mercado Libre) abren la búsqueda de alquileres del barrio. No usamos sus APIs ni mostramos sus avisos: solo mandamos a la persona al portal.
- **Prendé y apagá categorías** con los chips de arriba (subte, supermercados, carnicerías, verdulerías, panaderías, farmacias, kioscos, bares, cafés, salud, escuelas, bancos, plazas). Tocá un pin para ver qué es, o abrí una categoría en la lista para ver los más cercanos con su distancia.
- En el teléfono el informe es una **hoja que se asoma desde abajo**: cerrada deja ver el título y tres cifras; con el asa se abre.
- **Arrastrá el marcador** para mover el lugar; el informe se actualiza al soltarlo.
- **Buscá una dirección** y el mapa se acerca y encuadra el círculo. O probá uno de los seis ejemplos.
- **Cambiá el radio** (150 a 500 m): el círculo cambia al instante y el informe se pide una sola vez.
- Todo queda en la URL (`/?lat=-34.60371&lon=-58.38156&radio=300` o `/?direccion=…`): se comparte, se recarga y funciona el botón atrás.
- Tocar **fuera de la Ciudad** avisa y no gasta ningún pedido a la API.

> **Sobre los comercios del mapa.** Salen de OpenStreetMap (a través de los mapas de OpenFreeMap), no de BA Data: es un mapa colaborativo, así que puede faltar alguno o estar desactualizado, y la web lo dice donde los muestra. Los números del informe (delitos, ruido, anegamiento, subte) sí vienen de datos oficiales.

## Qué lo hace distinto

- **Dice lo que no sabe.** Cada indicador trae sus advertencias en lenguaje claro: la ubicación de los delitos es aproximada (el 45% de los hechos comparte punto con otros), los datos de 2025 figuran "en revisión por errores" en la fuente oficial, el relevamiento de anegamiento es de 2019. La caída de robos y hurtos de 2024 a 2025 no tiene una explicación confirmada, así que **no se compara con otros años**.
- **No inventa frases.** La web muestra las frases que arma el dominio y un test prohíbe palabras como "tendencia", "peligrosa", "segura" o "riesgo de inundación".
- **Se verifica.** Cada etapa se investigó, se redactó y la revisó alguien que no la escribió; cuando el verificador encontró algo, se volvió atrás. Está registrado en [`docs/`](docs/).

## Cómo funciona

```mermaid
flowchart LR
    Persona["Navegador<br/>React + MapLibre"] -->|"GET /v1/informe"| API["API NestJS"]
    API -->|"puerto Geocodificador"| USIG["USIG<br/>normalizador de direcciones"]
    API -->|"puerto ConsultasCiudad"| PostGIS[("PostgreSQL + PostGIS")]
    Carga["Carga repetible<br/>CSV · GeoJSON · WKT"] -->|"una transacción,<br/>totales verificados"| PostGIS
    Dominio["packages/dominio<br/>reglas y textos (TypeScript puro)"] -.-> API
    Dominio -.->|"solo contrato y tipos"| Persona
```

| Parte | Qué hace | Detalle |
|---|---|---|
| [`packages/dominio`](packages/dominio) | Qué se cuenta alrededor de una dirección, cómo se compara con la Ciudad y qué se dice. Sin HTTP, SQL ni red. | [`docs/dominio.md`](docs/dominio.md) |
| [`apps/api`](apps/api) | NestJS + PostgreSQL con PostGIS. Carga de datos repetible que aborta si una fuente cambió. | [`docs/api.md`](docs/api.md), [`docs/api-diseno.md`](docs/api-diseno.md) |
| [`apps/web`](apps/web) | React 19, Vite 8, Tailwind 4, MapLibre 6. Sistema de diseño con catálogo público. | [`docs/web.md`](docs/web.md) |

## Sistema de diseño

**Front.** Los tokens son variables CSS (una sola fuente de verdad) y cada par de colores se mide con la fórmula de contraste de WCAG en un test. El catálogo en `/sistema-de-diseno` muestra cada componente en todos sus estados y en los dos temas a la vez. Un solo acento azul petróleo; sin rojos ni verdes de alarma.

<p align="center">
  <img src="docs/capturas/sistema-de-diseno-claro.png" alt="Catálogo del sistema de diseño en tema claro" width="380">
  <img src="docs/capturas/sistema-de-diseno-oscuro.png" alt="Catálogo del sistema de diseño en tema oscuro" width="380">
</p>

La comparación con la Ciudad es una barra fina con un solo tono en tres pasos de claridad (menos, lo mismo, más) y las cifras escritas debajo; con conteo 0 no califica y dice cuánta Ciudad también tiene 0. Cada error tiene título, explicación y una acción, y nunca muestra un código.

<p align="center">
  <img src="docs/capturas/informe-oscuro.png" alt="Informe en tema oscuro" width="380">
  <img src="docs/capturas/informe-radio-cortado-claro.png" alt="Informe con el radio cortado por el límite de la Ciudad" width="380">
</p>

**Back.** El contrato de la API es su propio sistema de diseño: la unidad va en el nombre (`distanciaMetros`), los errores tienen siempre la forma `{ codigo, mensaje }` con un catálogo cerrado, cada indicador trae `fuente`, `advertencias` y `texto`, y los catálogos de la documentación se verifican contra el código. Detalle en [`docs/api-diseno.md`](docs/api-diseno.md).

## Datos

Todos de [BA Data](https://data.buenosaires.gob.ar) (licencias CC-BY), verificados descargando los archivos. El detalle, con lo verificado y lo que no, está en [`docs/fuentes.md`](docs/fuentes.md).

| Fuente | Licencia | Dato más reciente | Límite principal |
|---|---|---|---|
| Delitos (Mapa del Delito) | CC-BY | 2025 completo | Ubicación aproximada; 2025 "en revisión"; no se compara con 2024 |
| Reclamos al 147 (SUACI), solo ruido | CC-BY-2.5-AR | 2025 completo | Mide cuánto se reclama, no cuánto ruido hay |
| Sitios pasibles de anegamiento | CC-BY-2.5-AR | Relevamiento de 2019 | Sectores chicos y de 2019: no es el riesgo actual |
| Estaciones de subte | CC-BY-2.5-AR | Archivo de 2022 | Distancia en línea recta |
| Comunas (límite de la Ciudad) | CC-BY-2.5-AR | 2026 | Se une sin las astillas entre comunas |
| Barrios | CC-BY-2.5-AR | Se actualiza cada trimestre | Solo para elegir a qué búsqueda de alquileres mandar; contorno simplificado |
| USIG (direcciones) | Sin términos específicos | Servicio en vivo | Se cachea y se limita; sin respaldo si cae |

## Probarlo en tu máquina

Necesitás Node 20 o más. No hace falta Docker ni PostgreSQL: en desarrollo la base PostGIS corre en memoria.

```bash
npm install
npm run datos:descargar           # baja unos 300 MB de BA Data a ./datos (con reintentos)
PORT=3456 npm run dev:api         # carga los datos reales (~1 min) y levanta la API
npm run dev:web                   # en otra terminal: http://localhost:5173
```

En PowerShell: `$env:PORT=3456; npm run dev:api`. La documentación interactiva de la API queda en `http://localhost:3456/docs`.

## Tests

```bash
npm test                          # unitarios de las tres partes
npm run typecheck
npm run e2e                       # Playwright: compila la web y la prueba en Chromium (una vez: npx playwright install chromium)
DATOS_DIR=datos npm test -w @radiografia/api   # además, la carga contra los archivos reales
```

| Qué | Cantidad | Qué cubre |
|---|---|---|
| Dominio | 133 | Reglas, redacción, percentiles, parser de USIG |
| API | 177 (+13 que necesitan un PostgreSQL real o los archivos de BA Data) | Paridad PostGIS contra la referencia en memoria, carga, USIG, errores, seguridad, contrato contra la documentación |
| Web | 347 | Cliente de la API, componentes, flujos, mapa, contraste de cada par de tokens, peso del bundle |
| e2e | 68 | Navegador real y MapLibre real (clics, arrastre del marcador, teclado), la política de seguridad de contenido sin violaciones, accesibilidad con axe en dos temas (también con el mapa dibujado), teléfono y 320 px |

Los tests de la API corren contra PGlite (PostGIS en memoria). La misma batería de paridad, más la carga, el rollback y el pool de `pg`, está escrita también para un **PostgreSQL con PostGIS real** (`apps/api/test/postgres-real.test.ts`), que corre en el CI con `postgis/postgis`; **no se pudo ejecutar localmente** (no hay Docker ni PostgreSQL en la máquina de desarrollo), así que su primera corrida en el CI es la que lo confirma.

Además hay un control de aceptación contra los archivos reales de BA Data: la carga verifica en una transacción que los totales coincidan con lo documentado (por ejemplo 130.421 delitos con ubicación válida y 3.900 reclamos de ruido) y, si una fuente cambió, se deshace y avisa.

## Estado

Las cinco etapas están hechas y **publicadas** (Vercel + Neon, datos de BA Data cargados con los totales verificados). Ver [`docs/despliegue.md`](docs/despliegue.md) y [`PLAN.md`](PLAN.md).

Medido sobre la web publicada (Lighthouse, móvil, mediana de 3 corridas):

| Pantalla | Rendimiento | Accesibilidad | Buenas prácticas | SEO | Notas |
|---|---|---|---|---|---|
| Pantalla inicial con el mapa (diseño anterior, sin pines ni paneles flotantes; el nuevo está sin medir), 2026-12-22 | 75 | 100 | 100 | 100 | LCP 3,2 s; el JavaScript del mapa bloquea el hilo principal unos 700 ms |
| Portada anterior, sin mapa (antes del rediseño) | 100 | 100 | 100 | 100 | 93 KiB, LCP 0,9 s |

Además hay una prueba de humo con navegador real contra la web publicada (`apps/web/e2e-produccion`, 8 pruebas: acceso público, cabeceras, el informe real con sus números verificados, el mapa real, axe sobre la página en vivo, recarga directa, cambio de radio, errores y 320 px).

## Atribución

Datos: Gobierno de la Ciudad de Buenos Aires, [BA Data](https://data.buenosaires.gob.ar). Direcciones: [USIG](https://servicios.usig.buenosaires.gob.ar/normalizar/). Mapa: [OpenFreeMap](https://openfreemap.org) © OpenMapTiles, datos de [OpenStreetMap](https://www.openstreetmap.org/copyright).
