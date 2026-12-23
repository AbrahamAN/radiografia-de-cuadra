# Despliegue (etapa 5)

Estado: **publicado** en https://radiografia-de-cuadra.vercel.app (2026-12-08). Vercel + Neon, datos reales cargados. Este documento registra cómo quedó armado, qué se verificó y lo que salió distinto de lo previsto.

## Cómo queda armado

```
Vercel (un solo proyecto, un solo dominio)
 ├─ estáticos: apps/web/dist            ← la web (Vite)
 └─ función:  api/index.mjs             ← la API de Nest, empaquetada con esbuild
       rutas: /v1/*  /docs  /docs-json
                        │
                        ▼
              Neon (PostgreSQL + PostGIS)   ← los datos, cargados con `npm run datos:cargar`
```

- **Mismo origen.** La web y la API comparten dominio mediante reescrituras de `vercel.json`: no hace falta CORS ni `VITE_API_URL`, y `/docs` queda disponible.
- **La función** (`apps/api/src/vercel.ts`) crea la aplicación de Nest una vez por instancia y le pasa cada pedido a su servidor de Express. El paquete (`apps/api/dist/vercel.mjs`, unos 42 kB) incluye nuestro código y el dominio; lo que viene de `node_modules` queda como dependencia externa, que Vercel instala y rastrea.
- **Probado antes de publicar:** `apps/api/test/vercel.test.ts` empaqueta, importa el archivo como lo hace Vercel y le hace pedidos HTTP (informe, salud, fuentes, documentación, errores, cabeceras, recuperación si falta `DATABASE_URL`). También se comprobó `npm run build:vercel` completo y que `api/index.mjs` se importa.

## Variables de entorno

| Variable | Dónde | Valor |
|---|---|---|
| `DATABASE_URL` | Vercel (y `.env.local` para cargar datos) | Cadena de conexión **con pooling** de Neon (host `…-pooler…`). Es un secreto. |
| `DATABASE_URL_UNPOOLED` o `DATABASE_URL_DIRECTA` | Solo `.env.local` (opcional) | Cadena **directa** de Neon (la integración de Vercel la llama `DATABASE_URL_UNPOOLED`), que usa la carga de datos si existe. |
| `TRUST_PROXY` | Vercel | `1`: hay un proxy (el de Vercel) delante. Sin esto, el límite de uso por IP contaría a todos juntos. |
| `CORS_ORIGINS` | No hace falta | Con mismo origen no se usa; vacío deniega todo. |

`.env.local` está en `.gitignore`. La carga de datos lo lee sola (`process.loadEnvFile`); nadie tiene que pegar el secreto en un chat.

## Qué hace falta (depende de vos)

1. **GitHub.** Crear un repositorio vacío (público, para que se vea en el portfolio) y subir `main`. En esta máquina no hay `gh` ni remoto configurado.
   ```
   git remote add origin https://github.com/<usuario>/radiografia-de-cuadra.git
   git push -u origin main
   ```
   Con eso corre el CI (`.github/workflows/ci.yml`), incluida la prueba contra un PostgreSQL con PostGIS real, que no se pudo ejecutar en local.
2. **Vercel.** Importar ese repositorio como proyecto nuevo (raíz del repositorio; Vercel toma `vercel.json`) y cargar `TRUST_PROXY=1` en *Settings → Environment Variables*.
3. **Neon, desde Vercel.** Tu cuenta de Neon es una organización *administrada por Vercel* ("NEON × Vercel"): desde la consola de Neon no se pueden crear proyectos (da `action restricted; reason: "organization is managed by Vercel"`). La base se crea desde el proyecto de Vercel, en la pestaña **Storage → Create Database → Neon** (región São Paulo). Eso la conecta al proyecto y carga las variables de conexión solas. PostGIS se activa cuando la carga corre `CREATE EXTENSION postgis`.
4. **`.env.local`.** Para cargar los datos desde esta máquina hacen falta las cadenas de conexión en un archivo `.env.local` en la raíz del repositorio (copiadas de *Settings → Environment Variables* del proyecto de Vercel, o de *Connect* en el proyecto de Neon):
   ```
   DATABASE_URL=postgres://…-pooler…/neondb?sslmode=require
   DATABASE_URL_UNPOOLED=postgres://…/neondb?sslmode=require
   ```

## Qué hago yo cuando esté eso

1. `npm run datos:descargar` y `npm run datos:cargar`: carga los datos reales en Neon en una transacción y verifica los totales (si algo no coincide, deshace todo).
2. Primer deploy en Vercel y comprobación sobre la URL real: `/v1/salud`, `/v1/fuentes`, los seis ejemplos, recarga directa en `/informe`, cabeceras, `/docs`, modo oscuro y mapa.
3. Lighthouse sobre la web publicada (hoy no hay medición de las pantallas finales) y la prueba de humo de los límites.
4. Agregar el link y los números medidos al README.

## Límites y decisiones

- **Límite de uso y cachés por instancia.** Vercel puede tener varias instancias de la función: el límite de 20 pedidos por minuto, la caché de direcciones de USIG y la del informe son de memoria de cada instancia, no compartidas. La CDN ayuda: los informes buenos llevan `Cache-Control: public, s-maxage=3600` y se sirven sin tocar la función; los errores no se cachean. Si hiciera falta un límite global, habría que usar un almacén compartido (por ejemplo Upstash o la protección de Vercel).
- **Arranque en frío.** La primera consulta tras un rato sin tráfico paga el arranque de Nest y de la conexión a Neon (que además se duerme). La web avisa a los 4 s ("El servidor está despertando").
- **Conexiones.** Cada instancia abre como mucho 2 conexiones, y se usa la cadena con pooling de Neon para no agotar el límite de conexiones de la base.
- **USIG** se consulta desde la región de la función (hoy no se fijó una). Sigue sin tener términos de uso específicos ni respaldo: ver `docs/fuentes.md`.
- **Cabeceras de seguridad** definidas en `vercel.json`: `nosniff`, `Referrer-Policy`, `Permissions-Policy` y `X-Frame-Options: DENY`.
- **Sin CSP.** Una política estricta chocaría con el script inline que aplica el tema antes de pintar y con MapLibre (necesita `blob:` y estilos en línea). Se deja para más adelante, con nonces o un hash del script, y se prueba con el mapa real antes de activarla.
- **Mapas de código públicos.** El build incluye los `.map` de la web (`build.sourcemap: true`): para un portfolio que muestra el código es una decisión razonable; si no se quisiera, se cambia a `false`.
- **Costos.** Neon y Vercel tienen planes gratuitos suficientes para esto. Los límites de cada plan y los de OpenFreeMap (sin SLA, sin límite declarado) no se verificaron para tráfico alto.
- **Actualizar los datos.** El workflow `carga-real.yml` comprueba una vez por mes que las fuentes de BA Data sigan dando los totales verificados. Si cambian, la carga falla con "La fuente cambió; revisá `docs/fuentes.md`" en lugar de cargar en silencio.
- **Revertir.** Vercel guarda cada deploy: se vuelve al anterior desde el panel. La base se recarga con `npm run datos:cargar` (es idempotente).

## Sin verificar

El PostgreSQL real de Neon (el CI usa `postgis/postgis`, y local usa PGlite), el comportamiento del empaquetado dentro de Vercel (se probó el archivo, no la plataforma), los arranques en frío medidos, la recarga directa en un host estático real y Lighthouse sobre la web publicada.

## Registro de la publicación (2026-12-08)

**Qué quedó publicado.** Proyecto de Vercel `radiografia-de-cuadra` (dominio `radiografia-de-cuadra.vercel.app`), repositorio https://github.com/AbrahamAN/radiografia-de-cuadra, base Neon `radiografia-db` en São Paulo, creada desde Vercel. Producción es pública; Vercel Authentication quedó solo para los Preview.

**Qué salió distinto de lo previsto:**

1. **Neon no se puede crear desde su consola** en esta cuenta: es una organización *administrada por Vercel* y devuelve `action restricted; reason: "organization is managed by Vercel"`. La base se creó desde Vercel (`vercel integration add neon --name radiografia-db --meta region=gru1`), que además cargó las variables de conexión (`DATABASE_URL` con pooling y `DATABASE_URL_UNPOOLED` directa, que es la que usa la carga).
2. **El primer build falló** (`Missing script: "build:vercel"`): el proyecto se importó con el *Root Directory* en `apps/web` (por eso se llamaba `web` y detectó "vite"). Se corrigió dejando la raíz del repositorio, sin framework y con Node 24.x (Vercel proponía 26.x; todo se probó con 24).
3. **El conector de Vercel solo tenía lectura** (403 al intentar cambiar la configuración): esos cambios se hicieron con el CLI, autorizado por vos con el flujo de dispositivo, y la sesión se cerró al terminar.
4. **La protección de acceso** estaba activa también en producción: cualquiera que abriera el link veía un login de Vercel. Se pasó a "solo Preview".
5. **El CI falló una vez** en el e2e (sin cambios de código) y pasó en la siguiente corrida; la causa no se pudo ver porque faltaban las anotaciones. Se sospecha de los tests del mapa, que usan la red real. Playwright ahora publica los fallos como anotaciones.

**Qué se verificó sobre la web publicada** (sin sesión de Vercel, como la vería cualquiera):

- `/v1/salud` da `ok`; `/v1/fuentes` muestra las cinco fuentes con su carga; los seis informes de ejemplo dan **exactamente** los valores medidos en local; la caché de la CDN responde `HIT`; los errores no se cachean y no filtran nada.
- Recarga directa en `/informe`, `/sistema-de-diseno` y `/docs`: 200.
- Navegador real (Playwright): 8 pruebas de humo, incluida accesibilidad (axe, WCAG A y AA) sobre la página en vivo con el mapa dibujado y 320 px sin scroll horizontal.
- Lighthouse móvil, mediana de 3 corridas: portada 100/100/100/100; informe 81/100/100/100. El informe pierde puntos de rendimiento por el JavaScript del mapa (TBT 747 ms, LCP 0,94 s, CLS 0,024).
- La carga contra Neon (un PostGIS real) reprodujo los totales verificados en la transacción, y la prueba de la API contra `postgis/postgis` pasa en el CI.

**Pendiente o por vigilar:**

- **Variables sobrantes.** La integración de Neon cargó variables que este proyecto no usa (`NEON_AUTH_*`, `NEON_DATA_API_URL`, `VITE_NEON_AUTH_URL`, `PGPASSWORD`, `POSTGRES_*`). Conviene borrar las que no se usan para achicar la superficie; `VITE_NEON_AUTH_URL` solo llegaría al navegador si el código la leyera, y no lo hace.
- ~~**Aviso de `pg` sobre `sslmode`.**~~ Resuelto el 2026-12-22: `conSslEstricto` (en `apps/api/src/persistencia/pg.ts`) reemplaza `sslmode=require`, `prefer` y `verify-ca` por `verify-full`, que es lo que `pg` 8 hace hoy con esos valores, así que no cambia nada y deja de depender del cambio de la v9. Probado contra Neon: conecta y no avisa.
- **Primera consulta de cada dirección** tarda entre 1 y 3 s (arranque de la función, USIG y Neon); las repetidas salen de la CDN.
- **Sin medir:** tráfico alto, costos fuera del plan gratuito, y la caída de OpenFreeMap o de USIG (hay mensajes para cada caso, pero no se probó una caída real).

## Registro del rediseño (2026-12-22)

- **Qué se publicó.** La web abre en el mapa de la Ciudad (ver `docs/web.md`, "Rediseño: el mapa primero"), la API acepta `lat` y `lon` (ver `docs/api-diseno.md`), y se sumó una política de seguridad de contenido.
- **CSP.** Va en `vercel.json` y excluye `/docs`, `/v1` y `/api`. Los e2e corren con la misma política.
- **`sslmode`.** Ver arriba.
- **Lighthouse de la pantalla nueva** (móvil, mediana de 3 corridas sobre producción): rendimiento **75**, accesibilidad, buenas prácticas y SEO 100. Bajó desde el 100 de la portada anterior porque el mapa ahora está en la pantalla principal: LCP 3,2 s y 700 ms de bloqueo del hilo principal por el JavaScript de MapLibre. Es el precio de abrir directamente en el mapa. Lo que se hizo para achicarlo: el mapa sigue en su chunk y no se pide hasta que la página terminó de cargar y el navegador está libre (de ~69 a ~73 en una prueba local, 3 corridas por variante). Lo que no se hizo: un mapa estático de portada que se vuelva interactivo al tocarlo.
- **USIG caído (observado el 2026-12-22).** Durante la verificación el normalizador de direcciones respondió 502 también desde otra máquina. La web mostró el mensaje claro («El servicio de direcciones no responde»); elegir un lugar tocando el mapa siguió andando porque no pasa por USIG. Las pruebas de humo que buscan por dirección dependen de que USIG esté arriba.

- **Lighthouse del diseño final** (paneles flotantes, pines y alquileres; móvil, 3 corridas sobre producción, 2026-12-23): rendimiento **73 a 75**, accesibilidad, buenas prácticas y SEO **100**, LCP 0,9 a 1,1 s, CLS 0,06. El rendimiento no pasa de 75 por el bloqueo del hilo principal (TBT 1,2 a 1,5 s) que hace el JavaScript de MapLibre: es el precio de abrir directo en el mapa. El 75 de arriba, con LCP de 3,2 s, era de la versión anterior de la pantalla. (Un intento intermedio de medir fue bloqueado por el «Security Checkpoint» de Vercel, que desafía a una IP con muchos pedidos automatizados seguidos; no afecta a una persona con un navegador.)

