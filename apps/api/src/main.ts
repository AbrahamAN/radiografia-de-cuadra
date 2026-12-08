import { AdaptadorUsig } from './geocodificacion/adaptador-usig';
import { configuracionDesdeEntorno } from './http/config';
import { crearApp } from './http/app';
import { AdaptadorPostgis } from './persistencia/adaptador-postgis';
import { crearBasePg } from './persistencia/pg';
import { RepositorioFuentesSql } from './persistencia/repositorio-fuentes';

async function main(): Promise<void> {
  const url = process.env['DATABASE_URL'];
  if (!url) throw new Error('Falta DATABASE_URL.');
  const configuracion = configuracionDesdeEntorno(process.env);
  const db = crearBasePg(url);

  const app = await crearApp({
    consultas: new AdaptadorPostgis(db),
    geocodificador: new AdaptadorUsig(),
    repositorioFuentes: new RepositorioFuentesSql(db),
    comprobarBase: async () => {
      await db.query('SELECT 1');
      return true;
    },
    configuracion,
  });
  await app.listen(configuracion.puerto);
  console.log(`API escuchando en el puerto ${configuracion.puerto} (documentación en /docs)`);
}

main().catch((error: Error) => {
  console.error(error.message);
  process.exitCode = 1;
});
