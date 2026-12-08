import type { Poligono } from '@radiografia/dominio';
import type { DbTransaccional } from '../persistencia/db';

/** Los anillos interiores de menos de esta superficie son astillas entre comunas; los más grandes son huecos reales. */
export const AREA_MINIMA_DE_HUECO_M2 = 1_000;

/**
 * Une las comunas en el límite de la Ciudad y descarta las astillas interiores.
 * Al unir las 15 comunas quedan 162 astillas de menos de 2 m² entre ellas: si se dejaran,
 * contarían como borde y marcarían círculos como cortados donde no lo están.
 * Un anillo interior de 1.000 m² o más se conserva: sería un hueco real (un enclave que no es de la Ciudad).
 */
export async function unirComunas(
  db: DbTransaccional,
  comunas: readonly (readonly Poligono[])[],
): Promise<{ limite: Poligono[]; anillosInterioresDescartados: number }> {
  if (comunas.length === 0) throw new Error('No hay comunas para armar el límite de la Ciudad.');
  await db.exec('CREATE EXTENSION IF NOT EXISTS postgis');
  return db.transaccion(async (tx) => {
    await tx.query('CREATE TEMP TABLE IF NOT EXISTS comuna_tmp (g geometry)');
    await tx.query('DELETE FROM comuna_tmp');
    for (const comuna of comunas) {
      await tx.query('INSERT INTO comuna_tmp (g) VALUES (ST_SetSRID(ST_GeomFromGeoJSON($1), 4326))', [
        JSON.stringify({ type: 'MultiPolygon', coordinates: comuna }),
      ]);
    }
    const { rows } = await tx.query<{ limite: string | null; descartados: number }>(
      `WITH unida AS (SELECT (ST_Dump(ST_Union(g))).geom AS geom FROM comuna_tmp),
            anillos AS (
              SELECT u.geom,
                     (SELECT count(*) FROM ST_DumpRings(u.geom) r
                       WHERE r.path[1] > 0 AND ST_Area(r.geom::geography) < $1::float8)::int AS chicos,
                     ARRAY(SELECT ST_ExteriorRing(r.geom) FROM ST_DumpRings(u.geom) r
                            WHERE r.path[1] > 0 AND ST_Area(r.geom::geography) >= $1::float8) AS grandes
                FROM unida u)
       SELECT ST_AsGeoJSON(ST_Multi(ST_Collect(ST_MakePolygon(ST_ExteriorRing(geom), grandes)))) AS limite,
              COALESCE(sum(chicos), 0)::int AS descartados
         FROM anillos`,
      [AREA_MINIMA_DE_HUECO_M2],
    );
    await tx.query('DROP TABLE comuna_tmp');
    const fila = rows[0];
    if (!fila?.limite) throw new Error('No se pudo calcular el límite de la Ciudad.');
    const geo = JSON.parse(fila.limite) as { coordinates: Poligono[] };
    return { limite: geo.coordinates, anillosInterioresDescartados: fila.descartados };
  });
}
