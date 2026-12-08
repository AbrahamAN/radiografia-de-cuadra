/**
 * Lo mínimo que el adaptador necesita de una base: lo cumplen `pg.Pool` (producción)
 * y `PGlite` con PostGIS (tests y desarrollo sin Docker).
 */
export interface Db {
  query<T = Record<string, unknown>>(sql: string, params?: readonly unknown[]): Promise<{ rows: T[] }>;
}

/** Una base que además puede ejecutar varias sentencias y agrupar en una transacción. */
export interface DbTransaccional extends Db {
  exec(sql: string): Promise<unknown>;
  transaccion<R>(trabajo: (db: Db) => Promise<R>): Promise<R>;
}
