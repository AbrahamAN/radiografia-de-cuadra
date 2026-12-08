import { resolve } from 'node:path';
import { crearBasePg } from '../persistencia/pg';
import { descargarArchivos } from './archivos';
import { cargarDesdeArchivos } from './cargar';

const carpeta = resolve(process.env['DATOS_DIR'] ?? 'datos');
const comando = process.argv[2];
const registrar = (mensaje: string): void => console.log(mensaje);

async function principal(): Promise<void> {
  if (comando === 'descargar') {
    await descargarArchivos(carpeta, { registrar });
    return;
  }
  if (comando === 'cargar') {
    const url = process.env['DATABASE_URL'];
    if (!url) throw new Error('Falta DATABASE_URL.');
    const db = crearBasePg(url);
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
