import pg from 'pg';
import type { Db, DbTransaccional } from './db';

/** Base PostgreSQL real (producción y CI) detrás de la misma interfaz que usan los tests con PGlite. */
export function crearBasePg(
  connectionString: string,
  opciones: { max?: number; /** Para la carga de datos: sin el tiempo máximo por consulta, que está pensado para las consultas de la API. */ sinLimiteDeTiempo?: boolean } = {},
): DbTransaccional & { cerrar(): Promise<void> } {
  const pool = new pg.Pool({
    connectionString,
    max: opciones.max ?? 5,
    connectionTimeoutMillis: 5_000,
    idleTimeoutMillis: 30_000,
    // Una consulta no puede quedar colgada para siempre ocupando una conexión.
    statement_timeout: opciones.sinLimiteDeTiempo ? 0 : 15_000,
    query_timeout: opciones.sinLimiteDeTiempo ? 0 : 20_000,
  });
  // Sin este manejador, una conexión ociosa que se corta (reinicio, failover) emitiría 'error' sin listener y mataría el proceso.
  pool.on('error', (error) => console.error(`Conexión ociosa de la base cortada: ${error.message}`));
  return {
    query: (sql, params) => pool.query(sql, params as unknown[]) as never,
    exec: async (sql) => {
      await pool.query(sql);
    },
    transaccion: async <R>(trabajo: (db: Db) => Promise<R>): Promise<R> => {
      const cliente = await pool.connect();
      try {
        await cliente.query('BEGIN');
        const resultado = await trabajo({ query: (sql, params) => cliente.query(sql, params as unknown[]) as never });
        await cliente.query('COMMIT');
        return resultado;
      } catch (error) {
        await cliente.query('ROLLBACK');
        throw error;
      } finally {
        cliente.release();
      }
    },
    cerrar: () => pool.end(),
  };
}
