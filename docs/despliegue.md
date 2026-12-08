# Despliegue (etapa 5)

Estado: **preparado y probado en local; sin publicar.** Todo lo que se puede verificar sin las cuentas externas está verificado. Faltan tres cosas que dependen de vos (ver "Qué hace falta").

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
| `DATABASE_URL_DIRECTA` | Solo `.env.local` (opcional) | Cadena **directa** de Neon, que usa la carga de datos si existe. |
| `TRUST_PROXY` | Vercel | `1`: hay un proxy (el de Vercel) delante. Sin esto, el límite de uso por IP contaría a todos juntos. |
| `CORS_ORIGINS` | No hace falta | Con mismo origen no se usa; vacío deniega todo. |

`.env.local` está en `.gitignore`. La carga de datos lo lee sola (`process.loadEnvFile`); nadie tiene que pegar el secreto en un chat.

## Qué hace falta (depende de vos)

1. **Neon.** Crear un proyecto en [neon.tech](https://neon.tech) (región `aws-sa-east-1`, São Paulo, la más cercana). PostGIS se activa solo cuando la carga corre `CREATE EXTENSION postgis`. Copiar las dos cadenas de conexión (con y sin pooling) a un archivo `.env.local` en la raíz del repositorio:
   ```
   DATABASE_URL=postgres://…-pooler…/neondb?sslmode=require
   DATABASE_URL_DIRECTA=postgres://…/neondb?sslmode=require
   ```
2. **GitHub.** Crear un repositorio vacío (público, para que se vea en el portfolio) y subir `main`. En esta máquina no hay `gh` ni remoto configurado.
   ```
   git remote add origin https://github.com/<usuario>/radiografia-de-cuadra.git
   git push -u origin main
   ```
   Con eso corre el CI (`.github/workflows/ci.yml`), incluida la prueba contra un PostgreSQL con PostGIS real, que no se pudo ejecutar en local.
3. **Vercel.** Importar ese repositorio como proyecto nuevo (raíz del repositorio; Vercel toma `vercel.json`) y cargar `DATABASE_URL` y `TRUST_PROXY` en *Settings → Environment Variables* (el secreto lo cargás vos en el panel).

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
