import type { CargaDeFuente, RepositorioFuentes } from '../http/tokens';
import type { Db } from './db';

/** Lee de `carga_meta` qué se cargó y cuándo. No expone rutas, hashes ni nada interno. */
export class RepositorioFuentesSql implements RepositorioFuentes {
  constructor(private readonly db: Db) {}

  async ultimasCargas(): Promise<CargaDeFuente[]> {
    const { rows } = await this.db.query<{ fuente: string; filas: number | null; descartadas: number | null; cargado_en: Date | string }>(
      'SELECT fuente, filas, descartadas, cargado_en FROM carga_meta ORDER BY fuente',
    );
    return rows.map((r) => ({
      fuente: r.fuente,
      filas: r.filas,
      descartadas: r.descartadas,
      cargadoEn: new Date(r.cargado_en).toISOString(),
    }));
  }
}
