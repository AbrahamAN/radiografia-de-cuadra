import type { IncomingMessage, ServerResponse } from 'node:http';
import { AdaptadorUsig } from './geocodificacion/adaptador-usig';
import { crearApp, type Dependencias } from './http/app';
import { configuracionDesdeEntorno } from './http/config';
import { AdaptadorPostgis } from './persistencia/adaptador-postgis';
import { crearBasePg } from './persistencia/pg';
import { RepositorioFuentesSql } from './persistencia/repositorio-fuentes';

type Manejador = (req: IncomingMessage, res: ServerResponse) => void;

/**
 * Convierte la aplicación de Nest en una función de Vercel: se crea una vez por instancia (el arranque de Nest
 * cuesta, y una instancia atiende muchos pedidos) y cada pedido se le pasa al servidor de Express que Nest ya armó.
 * Las dependencias llegan por una fábrica para poder probar el empaquetado sin una base real.
 */
export function crearManejador(fabrica: () => Dependencias | Promise<Dependencias>): (req: IncomingMessage, res: ServerResponse) => Promise<void> {
  let iniciado: Promise<Manejador> | undefined;
  return async (req, res) => {
    iniciado ??= (async () => {
      const app = await crearApp(await fabrica());
      await app.init();
      return app.getHttpAdapter().getInstance() as Manejador;
    })();
    try {
      (await iniciado)(req, res);
    } catch (error) {
      // Si el arranque falla (por ejemplo, falta DATABASE_URL) se vuelve a intentar en el próximo pedido.
      iniciado = undefined;
      console.error(error instanceof Error ? error.message : String(error));
      res.statusCode = 500;
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify({ codigo: 'ERROR_INTERNO', mensaje: 'Ocurrió un error inesperado. Probá de nuevo más tarde.' }));
    }
  };
}

/** Dependencias reales: PostgreSQL con PostGIS (Neon) por DATABASE_URL, y USIG. */
export function dependenciasDesdeEntorno(env: Record<string, string | undefined> = process.env): Dependencias {
  const url = env['DATABASE_URL'];
  if (!url) throw new Error('Falta DATABASE_URL.');
  // Cada instancia serverless abre pocas conexiones: muchas instancias a la vez agotarían el límite de la base.
  const db = crearBasePg(url, { max: 2 });
  return {
    consultas: new AdaptadorPostgis(db),
    geocodificador: new AdaptadorUsig(),
    repositorioFuentes: new RepositorioFuentesSql(db),
    comprobarBase: async () => {
      await db.query('SELECT 1');
      return true;
    },
    configuracion: configuracionDesdeEntorno(env),
  };
}

export default crearManejador(() => dependenciasDesdeEntorno());
