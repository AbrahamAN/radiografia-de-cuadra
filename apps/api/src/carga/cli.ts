import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { crearBasePg } from '../persistencia/pg';
import { descargarArchivos } from './archivos';
import { cargarDesdeArchivos } from './cargar';

/** Lee `.env.local` (subiendo desde la carpeta actual hasta encontrarlo): ahí va DATABASE_URL, que es un secreto y no se pega en ningún lado. */
function cargarEntornoLocal(): void {
  let dir = resolve('.');
  for (;;) {
    const archivo = resolve(dir, '.env.local');
    if (existsSync(archivo)) {
      process.loadEnvFile(archivo);
      return;
    }
    const padre = dirname(dir);
    if (padre === dir) return;
    dir = padre;
  }
}
cargarEntornoLocal();

const carpeta = resolve(process.env['DATOS_DIR'] ?? 'datos');
const comando = process.argv[2];
const registrar = (mensaje: string): void => console.log(mensaje);

async function principal(): Promise<void> {
  if (comando === 'descargar') {
    await descargarArchivos(carpeta, { registrar });
    return;
  }
  if (comando === 'cargar') {
    // Para cargar se prefiere la conexión directa (sin pooling): la carga usa una tabla temporal y una transacción larga.
    // La integración de Neon de Vercel la llama DATABASE_URL_UNPOOLED; a mano se puede usar DATABASE_URL_DIRECTA.
    const url = process.env['DATABASE_URL_DIRECTA'] ?? process.env['DATABASE_URL_UNPOOLED'] ?? process.env['DATABASE_URL'];
    if (!url) throw new Error('Falta DATABASE_URL (o DATABASE_URL_UNPOOLED / DATABASE_URL_DIRECTA). Definila en .env.local, en la raíz del repositorio.');
    const db = crearBasePg(url, { sinLimiteDeTiempo: true });
    try {
      const resumen = await cargarDesdeArchivos(db, carpeta, { registrar });
      console.log(JSON.stringify(resumen, null, 2));
    } finally {
      await db.cerrar();
    }
    return;
  }
  throw new Error('Uso: cli.ts descargar | cargar   (DATOS_DIR y DATABASE_URL por variable de entorno)');
}

principal().catch((error: Error) => {
  console.error(error.message);
  process.exitCode = 1;
});
