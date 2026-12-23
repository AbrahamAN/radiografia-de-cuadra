# Web (etapa 4)

Estado: **v7, implementada y revisada** en `apps/web` (347 tests unitarios y 68 e2e). La v5 es el rediseño con el mapa como pantalla principal (ver "Rediseño: el mapa primero"). La v2 aplicó los 10 cambios obligatorios de la verificación; la v3 deja constancia de lo que se probó y de lo que los tests encontraron. Se apoya en `docs/api.md`, `docs/api-diseno.md` y `docs/dominio.md`.

## Objetivo

Que cualquiera ponga una dirección de CABA y vea, en una pantalla, el informe de la API: cuatro indicadores con su fuente y sus límites, un mapa con el radio y las direcciones de ejemplo para probar sin escribir. Es un proyecto de portfolio: tiene que cargar rápido, verse cuidado y mostrar el sistema de diseño.

## Stack

| Pieza | Elección (versión probada) | Por qué |
|---|---|---|
| Build y dev | Vite 8.4.2 | Lo mismo que el proyecto anterior; rápido. |
| UI | React y React DOM 19.3.1, TypeScript 5.9 estricto | El stack del autor. |
| Estilos | Tailwind y `@tailwindcss/vite` 4.3.5, tokens en `@theme` | Los tokens del sistema de diseño son variables CSS: la fuente de verdad es un solo archivo. |
| Mapa | MapLibre GL JS 6.21.0, **cargado bajo demanda**, con imports nombrados | La portada no paga el peso del mapa. MapLibre 6 no tiene export default. |
| Rutas | React Router **^7** (7.18.7; la 8 ya existe y no se usa) | El informe se comparte con un link. |
| Tests | Vitest 5.1.2, Testing Library (react 16.3.3, dom 10.4.2, jest-dom 8.0.0, user-event 14.6.14), jsdom 31; Playwright 1.65.2 (Chromium) para e2e y capturas; Lighthouse 13.7 | `@testing-library/dom` se declara como dependencia propia. |
| Contrato compartido | `@radiografia/dominio/contrato`: radios, códigos, esquema y validador, y tipos | La web no redefine el contrato y no arrastra `proj4`. |

- Con el subpath `contrato` (y `"sideEffects": false`) el JS inicial baja de 131 a 83 kB comprimidos: sin eso entraba `proj4` (48 kB). Un test falla si `proj4` aparece en el bundle.
- **Worker de MapLibre:** el build de Vite no emite `maplibre-gl-worker.mjs`; hay que importarlo con `?url` y llamar a `setWorkerUrl` antes de crear el mapa. Un e2e falla si la consola dice "Worker failed".
- jsdom no tiene WebGL: en los tests de componentes `Mapa` se reemplaza por un doble; el mapa real solo se prueba en Playwright.

## Pantallas

### `/` Pantalla única: el mapa de la Ciudad y el informe
Desde la v5 la portada y el informe son la misma pantalla (ver "Rediseño: el mapa primero"). Lo que sigue describe el informe; la portada de la v4 era el buscador y los ejemplos, que ahora viven en el panel de la izquierda cuando no hay un lugar elegido.

`/informe?…` redirige a `/?…` con los mismos parámetros, así que los enlaces viejos siguen andando.
- La URL es el estado: se puede compartir, recargar y usar el botón atrás.
- Encabezado con la dirección. La API devuelve la normalizada por USIG en mayúsculas y con sufijo (`CORRIENTES AV. 1234, CABA`): la web la muestra en formato de título ("Corrientes Av. 1234") sin el ", CABA" y conserva el texto original en el `title`. Lo prueba un test con el ejemplo real.
- Radio activo y selector de radio (150 a 500, de a 50).
- Mapa: marcador de la dirección, círculo del radio y la estación de subte más cercana. Bajo demanda, con alternativa textual.
- Cuatro tarjetas de indicador (delitos, ruido, anegamiento, subte), cada una con: número principal, frase de la API tal cual, comparación con la ciudad, advertencias en lenguaje claro y la fuente con su fecha.
- Aviso global si viene `RADIO_CORTADO_POR_LIMITE`.
- Pie con atribución y enlace a `/sistema-de-diseno` y a la documentación de la API.
- Estructura semántica: un solo `<main>`, encabezados en orden, `lang="es-AR"`. Favicon incluido (sin él Lighthouse baja en mejores prácticas).

### `/sistema-de-diseno` Catálogo
Página pública con los tokens (color, tipografía, espacio, radios, sombras) y cada componente en todos sus estados, en claro y en oscuro. Es la parte que se muestra en el README.

## Estados y errores

| Situación | Qué ve la persona |
|---|---|
| Cargando | Esqueleto de las cuatro tarjetas; el foco no se pierde; anuncia "Buscando el informe" (`aria-live`). |
| `PARAMETRO_INVALIDO` (campo vacío) | Se valida antes de enviar: mensaje junto al campo, sin llamar a la API. |
| `DIRECCION_NO_ENCONTRADA` | "No encontramos esa dirección" + pista (calle y altura) + ejemplos. Muestra el mensaje de la API si lo hay. |
| `DIRECCION_FUERA_DE_CABA` | "Esa dirección no está en la Ciudad de Buenos Aires." |
| `RADIO_INVALIDO` | No debería ocurrir (el selector solo ofrece radios válidos y la URL se normaliza antes de pedir). Si la API igual lo devuelve, se muestra el error con "Volver al buscador"; no se corrige solo. |
| `PARAMETRO_INVALIDO` por dirección demasiado larga | El campo tiene `maxlength=200`; un texto de solo espacios se trata como vacío. |
| `LIMITE_DE_USO_EXCEDIDO` | "Hiciste demasiados pedidos" + cuenta regresiva con el `Retry-After` de la API (60 s si falta o no es un número); el botón se habilita al llegar al plazo. La cuenta usa un instante límite (`Date.now() + segundos`), no un `setInterval` acumulado, porque en pestañas en segundo plano el intervalo se atrasa. |
| `GEOCODIFICADOR_NO_DISPONIBLE` | "El servicio de direcciones no responde" + botón "Reintentar". |
| `RUTA_NO_ENCONTRADA` | Casi siempre es la URL de la API mal configurada: error genérico + "Reintentar". |
| `ERROR_INTERNO`, red caída o CORS bloqueado (`fetch` lanza `TypeError`), JSON inválido, cuerpo HTML de un 502, respuesta que no cumple el contrato | "No pudimos conectar con el servidor" + "Reintentar". Nunca se muestra texto técnico. |
| API lenta o dormida | Aviso a los 4 s ("El servidor está despertando, puede tardar"); a los 20 s se corta (`AbortSignal.timeout`) y se muestra el error de conexión. El timeout se distingue de la cancelación por el nombre del error (`TimeoutError` contra `AbortError`). |

- Cada error tiene un título, una explicación y una acción; los códigos no se muestran.
- Cada pedido se cancela (`AbortController`) si la persona hace otra búsqueda o cambia el radio; un `AbortError` no se trata como error.
- **Cambio de radio mientras carga:** se mantiene visible el informe anterior, atenuado y con `aria-busy`, en lugar de reemplazarlo por el esqueleto (así el foco del selector no se pierde). Cada cambio espera 300 ms antes de pedir (cuenta contra el límite de uso de 20 por minuto aunque la API responda desde caché).
- **URL:** un `radio` inválido (`abc`, `275`) se normaliza antes de llamar a la API con `replace`, no con `push`, para que "atrás" no vuelva a una URL inválida.
- La respuesta se valida antes de mostrarla con `validarContraEsquema` de `@radiografia/dominio/contrato` (el mismo esquema que prueba la API) en **modo tolerante**: un campo nuevo que agregue la API no rompe la web; uno que falta o tiene otro tipo sí, y se trata como error.

## Contenido: reglas de redacción

- La web **no escribe afirmaciones propias** sobre los datos: muestra las frases (`texto`) que arma el dominio. Lo que sí escribe son títulos, ayudas y explicaciones de las advertencias.
- Se mantienen las reglas del dominio: nada de "tendencia", "peligrosa", "segura", "tranquila", "riesgo de inundación" ni "alto" suelto; nunca un color de alarma para una banda.
- Voseo rioplatense, claro y corto.
- Explicación de cada advertencia (texto de la web, un test verifica que cubra todo el catálogo):

| Código | Explicación para la persona |
|---|---|
| `UBICACION_APROXIMADA` | Muchos hechos comparten el mismo punto en el mapa, así que la ubicación es aproximada y no sirve para hablar de una cuadra puntual. |
| `DATOS_2025_EN_REVISION` | La fuente oficial avisa que sus datos de 2025 están en revisión por errores. |
| `SIN_COMPARACION_ANUAL` | No se compara con años anteriores: la caída de 2024 a 2025 en robos y hurtos no tiene una explicación confirmada. |
| `DATO_2019` | El relevamiento de zonas que se anegan es de 2019. |
| `RADIO_CORTADO_POR_LIMITE` | Parte del radio queda fuera de la Ciudad, así que el conteo puede ser menor. |

## Sistema de diseño (front)

### Tokens (`src/estilos/tokens.css`, `@theme`)
- **Color:** neutros cálidos de papel y **un** acento azul petróleo (se descartó el óxido porque se parece al rojo de alarma que no se usa). Paleta verificada con cálculo WCAG:

| Token | Claro | Oscuro |
|---|---|---|
| papel | `#FAF7F2` | `#1A1714` |
| superficie | `#FFFFFF` | `#24201C` |
| hundido | `#F1ECE3` | `#14110F` |
| tinta | `#26221E` | `#F1ECE4` |
| atenuado | `#5F564C` | `#B3A99C` |
| borde decorativo | `#D8CFC2` | `#3A342D` |
| borde de interfaz | `#857A6C` | `#8B8073` |
| acento | `#1D5A6B` | `#7CC3D4` |
| sobre acento | `#FFFFFF` | `#10252B` |
| acento suave | `#E3EEF0` | `#1F3A42` |

  El **borde decorativo** (separadores) y el **borde de interfaz** (campos, botones) son tokens distintos: el primero da solo 1,44:1 y no puede usarse en un control. Sin rojo/verde de alarma.
- **Tipografía:** pila de sistema (sin fuentes externas), escala modular, números tabulares para cifras.
- **Espacio, radios, sombras y movimiento** con valores acotados; respeta `prefers-reduced-motion`.
- **Modo claro y oscuro:** según `prefers-color-scheme`, con selector manual guardado en `localStorage` (con `try/catch`).
- Contraste: un test calcula la relación WCAG de cada par de los tokens en claro y oscuro: texto sobre fondo 4,5:1; bordes de interfaz y foco 3:1; el borde decorativo queda fuera (solo decora).

### Componentes
`Boton`, `CampoDireccion`, `SelectorRadio`, `TarjetaIndicador`, `NumeroPrincipal`, `BarraComparacion`, `Advertencia`, `FuenteDelDato`, `EstadoCargando`, `EstadoError`, `Mapa`, `PieDeAtribucion`.
- Cada uno se documenta en el catálogo con todos sus estados (vacío, cargando, error, valor 0, valor alto, con advertencias).
- Accesibles: etiquetas reales, foco visible, orden de tabulación lógico, `aria-live` para estados, objetivos táctiles de 44 px.

### Visualización: `BarraComparacion`
Una barra horizontal de 0 a 100% de la ciudad con tres marcas: la parte de la ciudad con menos que esta zona (`percentilMenor`), la que tiene lo mismo (`percentilIgual`) y la mediana de la ciudad, con la cifra escrita al lado (no solo color). Con conteo 0 no se califica: dice cuánta ciudad también tiene 0.

## Mapa

- Se carga con `import()` dinámico (desde la v5 es el mapa principal, pero sigue en su propio chunk: el buscador y el texto aparecen sin esperarlo); mientras tanto se muestra un recuadro que ocupa el mismo lugar. Peso medido (gzip): JS 295 kB + worker 151 kB + CSS 10 kB, unos 456 kB.
- Imports nombrados (`Map`, `Marker`, `setWorkerUrl`…); el círculo y los marcadores en modo oscuro usan el acento claro.
- Capas propias en GeoJSON (círculo, marcador, estación) sobre el estilo base del proveedor (abajo).
- La atribución se muestra siempre.
- Desde la v5 es interactivo (clic, arrastre del marcador, botón para elegir el centro), pero sigue siendo opcional: si no carga, se puede buscar una dirección y el informe se entiende igual.

## Proveedor de mapa

Investigado el 2026-12-08 (fuentes al final de esta sección).

- **Elegido: OpenFreeMap**, estilos `https://tiles.openfreemap.org/styles/positron` (claro) y `.../styles/dark` (oscuro). Sin clave ni cuenta; el README del proyecto dice "The license of this project is MIT" y "There are no limits on the number of map views or requests". Los estilos responden 200 con `version: 8`; los tiles z14 de Buenos Aires también (vectoriales, ~283 kB comprimidos) con CORS abierto.
- **Atribución:** el TileJSON de OpenFreeMap ya la trae ("OpenFreeMap © OpenMapTiles Data from OpenStreetMap"): se usa el control por defecto. Agregar `customAttribution` la duplica (se probó). Un e2e verifica que aparezca una sola vez.
- **Descartados:** OSM `tile.openstreetmap.org` (solo raster, sin modo oscuro, "no SLA", pueden bloquear sin aviso); CARTO (los términos actuales piden clave y pueden poner marca de agua sin ella); MapTiler y Stadia (clave expuesta en el front, términos de uso no comercial).
- **Riesgo conocido:** OpenFreeMap no tiene SLA y se financia con donaciones. **Plan B:** Protomaps con un extracto de CABA en PMTiles autoalojado. El mapa está aislado detrás del componente `Mapa`, así que cambiar de proveedor toca un solo archivo; si falla, el informe se entiende igual (el mapa es un extra).
- **Verificado:** con el worker corregido, `positron` y `dark` dibujan en Chromium (círculo, marcador y calles sobre Buenos Aires) sin errores de consola; solo warnings propios de los estilos y de la GPU por software, que el e2e acepta.
- Fuentes: https://openfreemap.org/quick_start/ · https://github.com/hyperknot/openfreemap/blob/main/README.md · https://openfreemap.org/tos/ · https://operations.osmfoundation.org/policies/tiles/ · https://carto.com/legal/basemap-terms/

## Cambios necesarios en la API

Hechos antes de empezar la web (con tests):
1. `EstacionCercana` incluye `punto` (lat, lon): dominio, SQL, esquema y ejemplos.
2. CORS expone `Retry-After` (`exposedHeaders`): sin eso `headers.get('retry-after')` da `null` en el navegador.
3. `@radiografia/dominio` declara `"sideEffects": false` y un subpath `./contrato` (radios, códigos, esquema, validador con modo tolerante y tipos) que no importa `proj4`.

## Ejemplos

Seis direcciones elegidas con datos reales (se evaluaron 40 candidatas con la carga completa y USIG): Av. Corrientes 1234, Honduras 5000, Av. Triunvirato 4000, Av. Rivadavia 11000, Av. Don Pedro de Mendoza 1500 y Av. Castañares 4000. Cada una muestra un caso distinto (mucho movimiento, muchos reclamos, dentro de un sector de anegamiento, subte a más de 4 km, radio cortado por el límite, pocos hechos). Sus valores esperados están en `docs/ejemplos/direcciones.json` y la respuesta real de cada una en `docs/ejemplos/informe-*.json`; los e2e usan esas respuestas.

## Presupuesto y calidad

| Qué | Meta |
|---|---|
| JS inicial de la portada | menos de 110 kB comprimido (el piso medido es 83 kB: React DOM 68,5 + Router; la meta de 90 kB dejaba menos de 7 kB para toda la app) |
| Mapa | en un chunk aparte, solo en `/informe` (unos 456 kB comprimidos, medidos) |
| Lighthouse móvil, **portada** | rendimiento 90 o más; accesibilidad 100; mejores prácticas 100. **Medido sobre la web publicada: 100 / 100 / 100 / 100 (SEO)**. No está automatizado en el CI. |
| Lighthouse móvil, **informe con mapa** | accesibilidad 100 y mejores prácticas 95 o más; rendimiento sin meta de 90. **Medido sobre la web publicada: 81 / 100 / 100 / 100**: el JavaScript del mapa bloquea el hilo principal unos 750 ms (TBT), y el resto de las métricas está bien (LCP 0,94 s, CLS 0,024). |
| Sin errores en consola, sin advertencias de React | en los e2e |
| Ancho mínimo | 320 px sin scroll horizontal |

## Plan de tests

1. **Cliente de la API**: pedido, cancelación, validación del contrato, cada código de error mapeado, `Retry-After`.
2. **Componentes** (Testing Library): `CampoDireccion` (validación, Enter), `SelectorRadio` (solo radios válidos), `TarjetaIndicador` (valor 0, advertencias), `BarraComparacion` (marcas en la posición correcta, texto presente), `EstadoError` (una acción por error).
3. **Contenido**: las frases prohibidas no aparecen en ninguna pantalla (incluida la explicación de advertencias); el catálogo de advertencias de la web cubre todo `CODIGOS_ADVERTENCIA`.
4. **Contraste**: todos los pares de tokens en claro y oscuro, con los mínimos de arriba.
4b. **Bundle**: `proj4` no aparece en `dist`; la atribución del mapa aparece una vez; "Worker failed" no aparece en la consola.
5. **e2e (Playwright)** con la API simulada con las respuestas reales de `docs/ejemplos` y, en `mapa.spec.ts`, con el mapa real de OpenFreeMap: portada, búsqueda, cada ejemplo, cambio de radio (actualiza la URL, pide una sola vez, mantiene el informe anterior y el foco), historial ("atrás" desde un radio inválido), cada error (red caída, 502 con HTML, JSON roto, `Retry-After`, servidor lento), caída del chunk del mapa y de un tile, foco y título al navegar, modo oscuro, 320 px, axe sobre todas las pantallas y sobre el mapa dibujado. El *timeout* de 20 s se prueba en los tests unitarios del cliente, no en e2e; del teclado se prueba el primer Tab ("Saltar al contenido") y buscar sin mouse, no un recorrido completo. Sin errores de consola (se aceptan los warnings propios del estilo del mapa y de la GPU por software).
6. **Capturas** del catálogo y del informe (claro y oscuro) para el README, generadas por el mismo e2e.

## Fuera de alcance

Despliegue (etapa 5). Cuentas, historial, comparar dos direcciones, exportar a PDF. Autocompletado de direcciones mientras se escribe (USIG tiene un límite de uso que no lo permite sin servidor intermedio).

## Decisiones abiertas

1. Nombre definitivo del proyecto (hoy "Radiografía de la cuadra", provisorio).

## Registro del ciclo

- **Verificación de la spec (v1 a v2):** un verificador independiente armó un proyecto mínimo y probó el stack. Encontró 10 cambios obligatorios: MapLibre 6 sin export default y con el worker que Vite no emite; `proj4` entrando al bundle (131 contra 83 kB); atribución del mapa duplicada; `Retry-After` ilegible por CORS; `punto` de la estación inexistente; metas de peso irreales; estados de error y flujo del selector de radio sin definir; paleta y contraste.
- **Paleta:** los tres tonos categóricos propuestos al principio **no pasaron** el validador de la guía de visualización (colores casi grises y con poca diferencia entre vecinos). Como el informe no tiene gráficos multiserie, se eliminaron: la visualización usa un solo tono en tres pasos de claridad.
- **Defectos que encontraron los tests (ya corregidos):**
  1. Una respuesta tardía de un pedido cancelado pisaba el informe del pedido nuevo (carrera de pedidos). El hook ignoraba los errores de pedidos cancelados, pero no sus resultados.
  2. La pantalla de informe llamaba a la API con la dirección vacía antes de redirigir a la portada.
  3. axe-core marcó, en las cinco pantallas y los dos temas, que los enlaces dentro de un párrafo se distinguían solo por el color (WCAG 1.4.1): el CSS base de Tailwind les quita el subrayado.
- **Medido:** JS inicial de la portada 86,4 kB comprimidos (meta: menos de 110); el mapa va aparte (unos 300 kB + 151 kB del worker); `proj4` no está en ningún chunk (lo verifica `test/bundle.test.ts`).
- **Pruebas con el navegador real** (Chromium, build de producción, mapa de OpenFreeMap por la red real): los dos estilos del mapa dibujan sin errores de consola, con una sola atribución y marcadores; 13 chequeos de axe (WCAG 2 A y AA) en cinco pantallas y los dos temas; teclado solamente; 320 px sin scroll horizontal; objetivos táctiles de 44 px.
- **Sin medir:** Lighthouse sobre las pantallas finales (la medición del verificador fue sobre una portada mínima y una página de prueba con mapa) y la web desplegada (etapa 5).
- **Capturas** para el README: `CAPTURAS=1 npx playwright test e2e/capturas.spec.ts` las regenera en `docs/capturas/` con las respuestas reales de la API.

### Revisión independiente del código (v3 a v4)

Un revisor que no escribió el código encontró 3 defectos de gravedad alta, 7 medios y 8 bajos. Corregidos, cada uno con un test que falla si vuelve (se comprobó con mutaciones):

- **Altos.** (1) La web ignoraba `VITE_API_URL` para pedir el informe (solo andaba con el proxy de desarrollo): ahora sale de `src/config.ts`. (2) Si fallaba la descarga del chunk del mapa o de una pantalla, la página quedaba en blanco: hay un límite de errores alrededor del mapa y de las rutas, con alternativa y botón para reintentar. (3) Un JSON con la clave `__proto__` en `porTipo` o `porCategoria` tiraba abajo toda la app: los rótulos se buscan con `Object.hasOwn` y el validador compartido del dominio también (lo usa el servidor).
- **Medios.** El mapa no se recrea al cambiar el radio (antes se destruía el contexto WebGL y se volvía a pedir el estilo) y un tile caído ya no lo reemplaza por texto para siempre; los marcadores tienen rol y el mapa es una región con nombre (axe marcaba `aria-prohibited-attr` y `nested-interactive`, que el e2e escondía excluyendo el mapa: ahora no se excluye nada); título de la pestaña, foco al contenido al navegar y región en vivo que anuncia "Informe listo"; la cuenta regresiva ya no está dentro de `role="alert"`; el test de `replace` ahora recorre el historial real.
- **Bajos.** El informe de la dirección anterior ya no se ve ni un instante al cambiar de dirección (se guarda junto con su dirección); una dirección de más de 200 caracteres en la URL se avisa en lugar de recortarse; `fuente.url` solo se enlaza si es http(s); los años de los textos salen de los datos; el proxy de desarrollo cubre `/docs`.
- **Decisiones que quedaban para la publicación (etapa 5):** reescritura de rutas (hecha, `vercel.json`), política de CSP (hecha en la v5: el script del tema pasó a un archivo y MapLibre usa `worker-src blob:`) y si se publican los mapas de código (`build.sourcemap: true`, siguen publicados).
- **Sin verificar:** lectores de pantalla reales (releída de la cuenta regresiva, efecto de `aria-busy`), la web contra la API real con CORS, StrictMode en desarrollo (duplica el pedido y cuenta contra el límite de 20 por minuto, solo en dev), Lighthouse y un CSP efectivo.

## Rediseño: el mapa primero (v5, 2026-12-22)

**Qué cambió.** La web abría en una portada con un buscador y había que escribir una dirección para ver el mapa. Ahora abre directamente en el **mapa de la Ciudad**, con su contorno, y se explora: se toca un lugar, se arrastra el marcador o se busca una dirección. Es una sola pantalla (`/`), no dos.

**Diseño.**

| Pantalla | Disposición |
|---|---|
| Ancha (≥ 1024 px) | Panel a la izquierda (buscador, y debajo el informe, que scrollea solo) y el mapa ocupando el resto, a la altura de la ventana. |
| Teléfono | Buscador, mapa (60% del alto de la pantalla) e informe debajo. Con un lugar elegido aparece el enlace «Ir al informe ↓» junto al buscador. |

**Cómo se elige un lugar.** Hay cuatro formas y las cuatro terminan en la URL:

| Gesto | URL | Cámara |
|---|---|---|
| Buscar una dirección | `/?direccion=…&radio=300` | Encuadra el círculo y la estación, con animación. |
| Tocar el mapa | `/?lat=-34.60371&lon=-58.38156&radio=300` | No se mueve, salvo que el mapa esté muy alejado (acerca a un zoom de barrio) o el punto quede fuera de la vista. |
| Arrastrar el marcador y soltarlo | ídem | Ídem. |
| Botón «Elegir el centro del mapa» | ídem | No se mueve. Es la alternativa con teclado y la más cómoda con el dedo (se mueve el mapa y se elige el centro, marcado con una mira). |

**Decisiones.**

1. **Los puntos se redondean a 5 decimales (~1 m)** antes de ir a la URL y a la API. Así la URL es corta y dos clics casi iguales comparten el informe en la caché (la de la API y la de la CDN).
2. **Tocar fuera de la Ciudad no llama a la API.** El contorno (un GeoJSON de 5 kB, `src/contorno/caba.json`, generado con el mismo límite que usa la carga y simplificado a ~40 m, solo para dibujar y para este chequeo) dice si el punto está adentro; así no se gasta uno de los 20 pedidos por minuto. La API igual lo comprueba con el límite real, por si alguien la llama directamente. Se prueba con puntos reales: el Obelisco, Plaza Italia, La Boca y Liniers adentro; Vicente López, Avellaneda, el río y el (0, 0) afuera.
3. **El mapa se crea una sola vez.** Elegir otro lugar o cambiar el radio solo mueve el marcador, el círculo y la cámara; solo el cambio de tema lo recrea (y conserva lo que se estaba mirando). El círculo sigue al selector de radio al instante, sin esperar la respuesta.
4. **El mapa está limitado a la zona de la Ciudad** (`maxBounds` y zoom mínimo) y ya no usa gestos cooperativos: es la pantalla principal, no un recuadro dentro de una página que scrollea.
5. **El campo de dirección no se recrea al buscar:** sigue a la URL (atrás, un ejemplo, un enlace) pero conserva el foco. Al ser la misma pantalla, buscar ya no mueve el foco al contenido; el resultado se anuncia en la región en vivo.
6. **Sin dirección, un punto del mapa se llama «Lugar elegido en el mapa»** y muestra sus coordenadas. No se inventa una dirección: no se probó ningún servicio de geocodificación inversa.

**Política de seguridad de contenido (CSP).** Está en `vercel.json` y se manda con todo menos `/docs`, `/v1` y `/api` (la documentación interactiva de la API necesita estilos y scripts inline): `default-src 'self'`, scripts y estilos solo del propio sitio (sin `unsafe-inline` ni `unsafe-eval`), conexiones e imágenes solo al propio sitio y a `tiles.openfreemap.org`, `worker-src blob:` (MapLibre), sin frames ni `object`. Para poder quitar el `unsafe-inline`, el script que aplica el tema guardado pasó de estar dentro de `index.html` a `public/tema-inicial.js`. El servidor de vista previa que usan los e2e manda la misma política (la lee de `vercel.json`): una violación falla en el CI, y se comprobó con una mutación (sacar los tiles de `connect-src` hace fallar el e2e del mapa real).

**Pruebas nuevas.**

- Unitarias: el mapa contra un doble de MapLibre (clic, arrastre, botón, cámara según el origen, el marcador y la estación se mueven sin recrear nada, el tema recrea conservando la vista), el contorno de la Ciudad con puntos reales, el parser de `lat` y `lon` de la URL (`1e1`, vacíos y `NaN` se rechazan), y las pantallas con un doble del mapa que expone sus props.
- e2e (`e2e/explorar.spec.ts`, 11 pruebas): MapLibre **real** con un estilo local mínimo (no depende de ningún servicio externo, y por eso no es frágil en el CI): clic dentro y fuera de la Ciudad, arrastre del marcador, el botón con el teclado, enlaces con un lugar y atrás, enlaces viejos, teléfono y pantalla ancha. Se corrieron cinco veces seguidas sin fallar.
- Dos defectos que encontraron los e2e y no los unitarios: MapLibre le pone `position: relative` a su contenedor y pisaba el `absolute` de Tailwind (el mapa quedaba con 300 px de alto), y el botón del mapa quedaba tapado por la atribución en un teléfono.

## Rediseño estilo mapa de uso diario + comercios alrededor (v6, 2026-12-22)

**Qué se pidió.** Que la web se parezca más a la experiencia de un mapa de uso diario y que, al tocar el mapa o elegir una zona, aparezcan iconos con lo que hay alrededor: subte, carnicerías y otros comercios importantes.

**Cómo quedó.**

| Pieza | Qué es |
|---|---|
| El mapa | Ocupa toda la ventana. Todo lo demás flota encima, con paneles redondeados y sombra. |
| Buscador flotante | Marca, campo de dirección en forma de píldora con lupa, botón de tema (un ícono) y «Elegir el centro del mapa». |
| Chips de categorías | Una fila de botones que se prenden y apagan (`aria-pressed`), con el pictograma y el color de cada categoría y, cuando se sabe, cuántos hay. |
| Panel del informe | En pantalla ancha, una columna a la izquierda debajo del buscador (con su propio scroll). En un teléfono, una **hoja que se asoma desde abajo**: cerrada deja ver el título, el radio y tres cifras de resumen; el asa de arriba la abre y la cierra. |
| «Qué hay a menos de N m» | Una fila por categoría con cuántos hay y a cuánto está el más cercano; al abrirla, los más cercanos con nombre y distancia. Tocar uno lo marca en el mapa con un aro. |
| Pines del mapa | Un círculo de color con el pictograma de la categoría, dibujado con un canvas y agregado con `map.addImage`; los nombres aparecen con zoom de calle. Tocar un pin abre su categoría en la lista (y **no** elige un lugar nuevo). |

**De dónde salen los comercios (verificado).** De la capa `poi` de los mapas vectoriales de OpenFreeMap, que son datos de **OpenStreetMap** (licencia ODbL; la atribución ya está en el mapa y en la lista). No hay ningún servicio nuevo ni consulta a la API: el mapa ya descargó esas teselas, y `querySourceFeatures` las lee en el navegador. Se comprobó con las teselas reales de Buenos Aires (3.783 puntos en una zona de ~900 m del Obelisco, con duplicados) que las claves `clase/subclase` existen: `butcher/butcher`, `grocery/supermarket`, `grocery/greengrocer`, `bakery/bakery`, `pharmacy/pharmacy`, `bar/bar`, `bar/nightclub`, `cafe/cafe`, `restaurant/restaurant`, `hospital/hospital`, `school/school`, `bank/bank`, `atm/atm`, `park/park`, `railway/subway`, entre otras. Una muestra real (800 m alrededor del Obelisco) está en `apps/web/test/fixtures/poi-obelisco.json` y los tests la usan.

**Límites, dichos en la web.**

- **No son datos oficiales y pueden estar incompletos.** En pleno centro hay solo 6 carnicerías cargadas en el mapa: seguro faltan. La lista lo aclara en cada informe («puede faltar alguno o estar desactualizado. No son datos oficiales ni un listado completo»). Esto es distinto del resto del informe, cuyos números sí vienen de BA Data.
- **Solo con zoom de barrio.** Las teselas de zoom bajo traen los comercios filtrados por importancia. Con el mapa alejado de 14 niveles la lista **no muestra un resultado parcial**: pide acercar el mapa (`ZOOM_MINIMO_DE_LUGARES = 14`).
- **Subte.** La estación «más cercana» del informe sale del dataset oficial de BA Data y es la que dice la tarjeta «Subte más cercano». Los pines de subte son las estaciones de OpenStreetMap; si coinciden con la oficial (a menos de 150 m) no se repiten. Las dos fuentes no siempre coinciden: en Av. Corrientes 1234 la tarjeta dice 275 m (Tribunales) y OpenStreetMap tiene una estación de la línea B a 262 m. Es un desacuerdo entre fuentes, no un error de la web, y no se resolvió eligiendo una.
- **Sin nombre.** Muchos comercios de OpenStreetMap no tienen nombre cargado: se listan como «Farmacia sin nombre cargado».

**Categorías (13).** Subte, supermercados, carnicerías, verdulerías, panaderías, farmacias (prendidas al abrir); kioscos y almacenes, bares y boliches, cafés y restaurantes, salud, escuelas y universidades, bancos y cajeros, plazas y parques (apagadas: son muy numerosas y taparían el mapa). Cada una tiene un color y un pictograma propios: el color nunca es lo único que dice qué es. Los colores (`--cat-*`) distinguen, no califican; cada par color/pictograma y color/fondo del mapa se mide (3:1) en los dos temas.

**Decisiones.**

1. **Nada se lee dos veces.** El mapa solo vuelve a leer los comercios si cambió el resultado (firma por ids): el evento `idle` llega después de cada dibujo y sin esa guarda se entraría en un bucle. Lo prueba un test.
2. **Lo viejo no se muestra.** El mapa avisa los comercios junto con el lugar y radio para los que los leyó; si ya no coinciden con los actuales (se cambió el radio o el lugar), la lista los descarta.
3. **La cámara encuadra solo lo que queda libre.** Los paneles flotan sobre el mapa y tapaban la mitad del círculo: `margenesLibres()` le dice a `fitBounds` y `easeTo` cuánto tapan el buscador y el informe (columna de la izquierda en pantalla ancha; buscador arriba y hoja abajo en un teléfono). «Elegir el centro del mapa» elige el centro de lo que se ve, no el del lienzo.
4. **El botón «Elegir el centro del mapa» salió del mapa** y está en el buscador: la mira del centro ya no tiene sentido con el mapa a pantalla completa, y el botón queda cerca del campo para quien usa teclado.
5. **El asa de la hoja mide 44 px** (como todo control táctil del proyecto) y la hoja se cierra sola al elegir otro lugar.
6. **Las tarjetas se acomodan según el ancho de su panel** (consultas de contenedor `@2xl`), no de la ventana: el panel es angosto aunque la ventana sea ancha.
7. **Sin cabecera en la pantalla del mapa:** la marca está en el buscador. El catálogo y el 404 conservan la cabecera.

**Pruebas nuevas.** Unitarias: la extracción de comercios con la muestra real (deduplicación, radio, orden, estación oficial, nombres con caracteres de control), las categorías, los 26 pares de contraste de los colores, el mapa contra un doble (imágenes, filtros, lectura, no repetir, pin contra clic, aro del lugar elegido, márgenes), y las pantallas (chips, lista, hoja, botón del centro). e2e: con las teselas reales, la lista se llena en pleno centro, los chips traen su cuenta, apagar una categoría, marcar un comercio con su aro, y al alejar el mapa pide acercarlo. Dos defectos que encontraron los e2e y no los unitarios: el texto oculto de los chips (`sr-only` es `position: absolute`) se salía de su contenedor con scroll y agrandaba la página en 320 px; y el panel del catálogo crecía hasta el ancho de la fila de chips.

## Orden del panel y alquileres en la zona (v7, 2026-12-22)

**Qué se pidió.** Lo primero que tiene que verse en el panel de la izquierda son los delitos, el ruido y (más adelante) los problemas de luz, electricidad y agua; los supermercados y verdulerías iban primero. Y poder ver los alquileres de la zona, con el sitio mandando a los portales.

**Orden nuevo del panel.**

1. Encabezado: título, radio, las tres cifras de resumen y los **botones de alquiler** (un renglón: se ven sin bajar).
2. Selector de radio.
3. **Delitos registrados**, **Reclamos por ruido**, Anegamiento y Subte más cercano.
4. «Qué hay a menos de N m» (los comercios del mapa).

Los chips de categorías del mapa siguen arriba del mapa; lo que cambió es el panel. **Luz, electricidad y agua todavía no están:** no hay un dato verificado detrás (ver «Qué falta»).

**Botones «Alquileres en {barrio}».** Tres enlaces (ZonaProp, Argenprop, Mercado Libre) a la búsqueda de alquileres de departamentos del barrio donde cae el lugar elegido. No hay API, no se muestran avisos ni precios ni cuántos hay, y lo único que sale de la web es el nombre del barrio. El detalle de qué se verificó de cada portal está en `docs/fuentes.md` (anexo de barrios y portales).

- **El barrio.** Se calcula en el navegador con los 48 barrios de BA Data (36 kB, simplificados a ~9 m) que se bajan recién cuando hay un lugar elegido. Un lugar que no cae en ningún barrio (el río, un punto sobre el límite de la Ciudad) manda a la búsqueda de toda la Ciudad. Un punto a menos de ~9 m del borde entre dos barrios puede caer en el vecino.
- **«Zona» es el barrio, no el círculo.** Los portales filtran por barrio: la búsqueda no respeta el radio de 300 m ni la posición exacta.
- **Cada portal llama distinto a algunos barrios** y los errores no avisan: Argenprop mandaba «Nueva Pompeya» a Santa Fe y «Villa Santa Rita» a Córdoba; Mercado Libre redirige un nombre desconocido a una búsqueda de texto con un 200. Las excepciones están en `EXCEPCIONES` (`src/lib/alquileres.ts`).
- **Pruebas.** Los 48 barrios dan tres enlaces https distintos y bien formados (con un nombre hostil no se cuela nada en la URL), las excepciones corresponden a barrios reales, puntos conocidos caen en su barrio (el Obelisco en San Nicolás, Caminito en La Boca…) y puntos afuera de la Ciudad no caen en ninguno. Los enlaces abren en otra pestaña con `noopener noreferrer` y sin coordenadas. e2e: los botones aparecen y delitos y ruido quedan arriba de los comercios.

**Qué falta.** Los problemas de luz, electricidad y agua: hay que investigar qué dato abierto existe (los reclamos al 147 de BA Data podrían traer alumbrado o agua; los cortes de luz los reporta el ente regulador) antes de mostrar nada. Y mostrar los avisos dentro de la web (no solo mandar a los portales) pide un acuerdo o una API: ver la conversación del 2026-12-22 resumida en `docs/fuentes.md`.

## Revisión de código: bugs, responsabilidades y diseño (2026-12-23)

Una revisión de lo que se escribió en las últimas rondas (el mapa interactivo, los comercios, los alquileres), que hasta entonces no la había mirado nadie más que quien lo escribió. Encontró dos defectos y varios problemas de diseño; todo está corregido, con una prueba que falla si vuelve (se comprobó sacando el arreglo a propósito).

**Bugs.**

1. **Contenido enfocable pero invisible (accesibilidad, teléfono).** Con la hoja del informe cerrada, lo que queda debajo del título y el resumen está tapado por `overflow: hidden`, pero seguía en el orden de tabulación: con el teclado se llegaba a botones que no se veían, y un lector de pantalla los leía. Ahora, con la hoja cerrada en un teléfono, esa parte es `invisible` (fuera de la tabulación y del árbol de accesibilidad) y vuelve al abrir la hoja. Se probó con un navegador real: el selector de radio y los botones de alquiler están ocultos con la hoja cerrada y visibles al abrirla.
2. **Un error quedaba tapado.** La hoja se abría ante un error mediante un efecto, es decir *después* de dibujar el error: durante un instante el botón «Reintentar» estaba tapado. Ahora «abierta» se calcula al dibujar (`eleccionDeLaHoja ?? hayAlgoQueAtender`), sin efecto de por medio, y la persona puede cerrarla igual con el asa.
3. **El aro del comercio elegido desaparecía al cambiar el tema** (el mapa se recrea y se lleva sus marcadores). Ahora se vuelve a poner.
4. Un detalle de texto: el selector decía «Radio alrededor de la dirección» aun cuando el lugar es un punto del mapa; ahora dice «del lugar».

**Diseño.** Los dos archivos más grandes, `Explorador.tsx` (382 líneas) y `Mapa.tsx` (435), mezclaban varias responsabilidades (principio de responsabilidad única):

| Antes | Ahora |
|---|---|
| `Explorador` leía y validaba la URL, manejaba el radio con su espera, los comercios, el barrio, la hoja y dibujaba todo | `useSeleccion` (la URL es la fuente de verdad: qué lugar y qué radio, y las acciones para cambiarlos), `useComercios` (filtros, lo que el mapa leyó, cuál se mira), `useBarrio` (carga perezosa de los barrios), y los componentes `BuscadorFlotante`, `HojaDelInforme` y `ContenidoDelInforme`. `Explorador` quedó en ~100 líneas que solo juntan las piezas. |
| `Mapa` mezclaba el componente con la geometría, los marcadores DOM y las capas | `mapa/geometria.ts` (márgenes libres y encuadres), `mapa/marcadores.ts` (marcadores DOM con su rol y nombre) y `mapa/capas.ts` (contorno, círculo y pines). `Mapa.tsx` quedó en 337 líneas y solo coordina el ciclo de vida. |
| `useInforme(consulta: string \| Punto)`, con `''` como "no hay nada" | Una unión discriminada `Consulta = { tipo: 'direccion' } \| { tipo: 'punto' }` y `null` para "ninguna" (`api/consulta.ts`): el compilador obliga a tratar los dos casos. |
| Las dependencias de los efectos usaban un objeto nuevo en cada render (y se tapaba con comentarios de `eslint-disable`, aunque el proyecto no tiene ESLint) | Dependen de la clave de la consulta (`claveDeConsulta`), que solo cambia si cambia el lugar. Los comentarios sin función se sacaron. |

**API.** `InformeService` repetía las 15 líneas de «caché más consulta única» en cada tipo de consulta (principio abierto/cerrado: un tercer tipo habría pedido copiarlas otra vez) y el controlador conocía las reglas de «dirección o punto». Ahora: `CacheConVueloUnico` (`comun/`, con sus pruebas: una sola producción para pedidos simultáneos, un error no se guarda, un `throw` inmediato es un rechazo), `leerConsulta` en `validacion.ts` decide la forma de la consulta (`ConsultaDeInforme`) y el servicio tiene un solo `generar(consulta, radio)` que despacha por tipo. El dominio y los puertos (`Geocodificador`, `ConsultasCiudad`) no cambiaron: la API ya dependía de abstracciones.

**Lo que se revisó y estaba bien.** El dominio no sabe de HTTP, SQL ni red; la API depende de puertos y no de implementaciones (se prueba contra una base en memoria y contra PostgreSQL real con la misma batería de paridad); las entradas externas se validan en un solo lugar y los nombres que vienen de OpenStreetMap se muestran como texto (nunca como HTML); los enlaces a portales se arman solo con letras, números y guiones y abren con `noopener noreferrer`.

**Deuda que queda, dicha.**

- **No hay un linter ni un formateador** configurados (ESLint, Prettier): el estilo se mantiene a mano. Sería lo siguiente para sostener esto en el tiempo.
- **El peso inicial subió**: el JS de la primera pantalla pesa ~100 kB comprimidos (el límite que fijamos es 110): el buscador, los filtros y el informe ahora están ahí. Se puede achicar partiendo `ContenidoDelInforme` en un chunk aparte.
- **`Mapa.tsx` sigue siendo imperativo** (MapLibre lo es): los efectos que sincronizan marcador, círculo, cámara y comercios dependen de refs. Está cubierto por pruebas contra un doble, no por una abstracción más.

