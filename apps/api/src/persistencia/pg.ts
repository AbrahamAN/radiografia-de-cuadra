import pg from 'pg';
import type { Db, DbTransaccional } from './db';

/** Base PostgreSQL real (producción y CI) detrás de la misma interfaz que usan los tests con PGlite. */
export function crearBasePg(connectionString: string): DbTransaccional & { cerrar(): Promise<void> } {
  const pool = new pg.Pool({ connectionString, max: 5 });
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
