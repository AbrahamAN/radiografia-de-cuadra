import { PGlite } from '@electric-sql/pglite';
import { postgis } from '@electric-sql/pglite-postgis';
import type { Db, DbTransaccional } from '../persistencia/db';

/**
 * Base PostGIS en proceso (WASM): permite probar el SQL real y levantar la API sin Docker ni instalar PostgreSQL.
 * Solo para desarrollo y tests: `@electric-sql/pglite` es una dependencia de desarrollo.
 */
export async function crearBasePglite(): Promise<DbTransaccional & { cerrar(): Promise<void> }> {
  const pg = new PGlite({ extensions: { postgis } });
  await pg.waitReady;
  return {
    query: (sql, params) => pg.query(sql, params as unknown[]) as never,
    exec: (sql) => pg.exec(sql),
    transaccion: <R>(trabajo: (db: Db) => Promise<R>): Promise<R> =>
      pg.transaction((tx) => trabajo({ query: (sql, params) => tx.query(sql, params as unknown[]) as never })),
    cerrar: () => pg.close(),
  };
}
