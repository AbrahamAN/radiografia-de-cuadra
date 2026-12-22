/**
 * Genera el contorno de la Ciudad que dibuja el mapa de la web (apps/web/src/contorno/caba.json).
 * Usa el mismo límite que la carga (unión de las 15 comunas) y lo simplifica: solo es un dibujo, no se usa para calcular.
 *   npm run datos:descargar && npx tsx apps/api/scripts/contorno.ts
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { unirComunas } from '../src/carga/limite';
import { leerComunas } from '../src/carga/lectores';
import { crearBasePglite } from '../src/dev/pglite';

const AQUI = dirname(fileURLToPath(import.meta.url));
const TOLERANCIA_GRADOS = 0.0004; // ~40 m: el borde se ve bien a zoom de ciudad y el archivo queda chico

const db = await crearBasePglite();
try {
  const comunas = await leerComunas(join(AQUI, '../datos/comunas.geojson'));
  const { limite } = await unirComunas(db, comunas);
  await db.exec('CREATE EXTENSION IF NOT EXISTS postgis');
  const { rows } = await db.query<{ g: string }>(
    `SELECT ST_AsGeoJSON(ST_SimplifyPreserveTopology(ST_SetSRID(ST_GeomFromGeoJSON($1), 4326), $2::float8), 5) AS g`,
    [JSON.stringify({ type: 'MultiPolygon', coordinates: limite }), TOLERANCIA_GRADOS],
  );
  const geometria = JSON.parse(rows[0]!.g) as { type: string; coordinates: number[][][][] };
  // Solo el anillo exterior de cada polígono: los huecos del límite no se dibujan.
  const poligonos = geometria.coordinates.map((p) => [p[0]!]);
  const salida = { type: 'Feature', properties: {}, geometry: { type: 'MultiPolygon', coordinates: poligonos } };
  const destino = join(AQUI, '../../web/src/contorno/caba.json');
  mkdirSync(dirname(destino), { recursive: true });
  writeFileSync(destino, `${JSON.stringify(salida)}\n`);
  const puntos = poligonos.reduce((n, p) => n + p[0]!.length, 0);
  console.log(`Contorno: ${poligonos.length} polígono(s), ${puntos} puntos -> ${destino}`);
} finally {
  await db.cerrar();
}
