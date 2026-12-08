import type { Poligono } from '@radiografia/dominio';
import type { DbTransaccional } from '../persistencia/db';

/**
 * Une las comunas en el límite de la Ciudad y descarta los anillos interiores.
 * Al unir las 15 comunas quedan 162 astillas de menos de 2 m² entre ellas: si se dejaran,
 * contarían como borde y marcarían círculos como cortados donde no lo están.
 */
export async function unirComunas(
  db: DbTransaccional,
  comunas: readonly (readonly Poligono[])[],
): Promise<{ limite: Poligono[]; anillosInterioresDescartados: number }> {
  await db.exec('CREATE EXTENSION IF NOT EXISTS postgis');
  return db.transaccion(async (tx) => {
    await tx.query('CREATE TEMP TABLE IF NOT EXISTS comuna_tmp (g geometry)');
    await tx.query('DELETE FROM comuna_tmp');
    for (const comuna of comunas) {
      await tx.query('INSERT INTO comuna_tmp (g) VALUES (ST_SetSRID(ST_GeomFromGeoJSON($1), 4326))', [
        JSON.stringify({ type: 'MultiPolygon', coordinates: comuna }),
      ]);
    }
    const { rows } = await tx.query<{ limite: string; anillos: number }>(
      `WITH unida AS (SELECT (ST_Dump(ST_Union(g))).geom AS geom FROM comuna_tmp)
       SELECT ST_AsGeoJSON(ST_Multi(ST_Collect(ST_MakePolygon(ST_ExteriorRing(geom))))) AS limite,
              COALESCE(sum(ST_NumInteriorRings(geom)), 0)::int AS anillos
         FROM unida`,
    );
    await tx.query('DROP TABLE comuna_tmp');
    const fila = rows[0];
    if (!fila) throw new Error('No se pudo calcular el límite de la Ciudad.');
    const geo = JSON.parse(fila.limite) as { coordinates: Poligono[] };
    return { limite: geo.coordinates, anillosInterioresDescartados: fila.anillos };
  });
}
