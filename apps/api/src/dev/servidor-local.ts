import { resolve } from 'node:path';
import { cargarDesdeArchivos } from '../carga/cargar';
import { AdaptadorUsig } from '../geocodificacion/adaptador-usig';
import { crearApp } from '../http/app';
import { configuracionDesdeEntorno } from '../http/config';
import { AdaptadorPostgis } from '../persistencia/adaptador-postgis';
import { RepositorioFuentesSql } from '../persistencia/repositorio-fuentes';
import { crearBasePglite } from './pglite';

/**
 * Levanta la API completa con una base PostGIS en memoria y los datos reales de DATOS_DIR
 * (se bajan con `npm run datos:descargar`). Tarda un minuto en cargar y no guarda nada en disco.
 */
async function main(): Promise<void> {
  const carpeta = resolve(process.env['DATOS_DIR'] ?? 'datos');
  const db = await crearBasePglite();
  console.log(`Cargando los datos de ${carpeta} en una base PostGIS en memoria (~1 minuto)…`);
  await cargarDesdeArchivos(db, carpeta, { registrar: (m) => console.log(`  ${m}`) });

  const configuracion = configuracionDesdeEntorno(process.env);
  const app = await crearApp({
    consultas: new AdaptadorPostgis(db),
    geocodificador: new AdaptadorUsig(),
    repositorioFuentes: new RepositorioFuentesSql(db),
    comprobarBase: async () => (await db.query('SELECT 1')).rows.length === 1,
    configuracion,
  });
  await app.listen(configuracion.puerto);
  console.log(`Lista: http://localhost:${configuracion.puerto}/v1/informe?direccion=Av.%20Corrientes%201234  (documentación en /docs)`);
}

main().catch((error: Error) => {
  console.error(error.message);
  process.exitCode = 1;
});
