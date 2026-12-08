// Empaqueta la API como una función de Vercel: un solo archivo con nuestro código (la API y el dominio)
// y todo lo que viene de node_modules como dependencia externa (Vercel la instala y la rastrea).
import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';
import { dirname, isAbsolute, resolve } from 'node:path';

const aqui = dirname(fileURLToPath(import.meta.url));
const raiz = resolve(aqui, '..');

await build({
  entryPoints: [resolve(raiz, 'src/vercel.ts')],
  outfile: resolve(raiz, 'dist/vercel.mjs'),
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  tsconfig: resolve(raiz, 'tsconfig.json'),
  sourcemap: false,
  legalComments: 'none',
  plugins: [
    {
      name: 'dependencias-externas',
      setup(b) {
        // Todo import "de paquete" queda afuera, menos el dominio del propio repositorio (que es TypeScript sin compilar).
        b.onResolve({ filter: /^[^./]/ }, (args) => {
          // La entrada y las rutas absolutas (en Windows empiezan con una letra de unidad) no son paquetes.
          if (args.kind === 'entry-point' || isAbsolute(args.path)) return undefined;
          if (args.path.startsWith('@radiografia/')) return undefined;
          return { path: args.path, external: true };
        });
      },
    },
  ],
});
console.log('apps/api/dist/vercel.mjs listo');
