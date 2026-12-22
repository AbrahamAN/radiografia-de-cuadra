/**
 * Genera los barrios que usa la web para saber en qué barrio cae un lugar (apps/web/src/contorno/barrios.json).
 * Fuente: BA Data, "Barrios" (CC-BY-2.5-AR). Se simplifican a ~9 m: es para elegir a qué búsqueda de alquileres enviar,
 * no para calcular nada del informe (los números del informe usan el límite y los radios reales, en la base).
 *   npx tsx apps/api/scripts/barrios.ts
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { crearBasePglite } from '../src/dev/pglite';

const AQUI = dirname(fileURLToPath(import.meta.url));
const URL_BARRIOS = 'https://cdn.buenosaires.gob.ar/datosabiertos/datasets/ministerio-de-educacion/barrios/barrios.geojson';
const ORIGEN = join(AQUI, '../datos/barrios.geojson');
const DESTINO = join(AQUI, '../../web/src/contorno/barrios.json');
const TOLERANCIA_GRADOS = 0.00008;
const ESPERADOS = 48;

interface Entrada {
  properties: { nombre: string; comuna: number };
  geometry: { type: string; coordinates: number[][][] };
}

if (!existsSync(ORIGEN)) {
  mkdirSync(dirname(ORIGEN), { recursive: true });
  const r = await fetch(URL_BARRIOS);
  if (!r.ok) throw new Error(`No se pudo bajar los barrios (${r.status})`);
  writeFileSync(ORIGEN, Buffer.from(await r.arrayBuffer()));
}

const { features } = JSON.parse(readFileSync(ORIGEN, 'utf8')) as { features: Entrada[] };
if (features.length !== ESPERADOS) throw new Error(`Se esperaban ${ESPERADOS} barrios y hay ${features.length}: la fuente cambió.`);

const db = await crearBasePglite();
try {
  await db.exec('CREATE EXTENSION IF NOT EXISTS postgis');
  const barrios: { nombre: string; comuna: number; poligono: number[][] }[] = [];
  for (const f of features) {
    if (f.geometry.type !== 'Polygon') throw new Error(`${f.properties.nombre}: se esperaba un Polygon y es ${f.geometry.type}`);
    const { rows } = await db.query<{ g: string }>(
      'SELECT ST_AsGeoJSON(ST_SimplifyPreserveTopology(ST_SetSRID(ST_GeomFromGeoJSON($1), 4326), $2::float8), 5) AS g',
      [JSON.stringify(f.geometry), TOLERANCIA_GRADOS],
    );
    const simple = JSON.parse(rows[0]!.g) as { type: string; coordinates: number[][][] };
    // Solo el anillo exterior: ningún barrio tiene un hueco que importe para esto.
    barrios.push({ nombre: f.properties.nombre, comuna: f.properties.comuna, poligono: simple.coordinates[0]! });
  }
  mkdirSync(dirname(DESTINO), { recursive: true });
  writeFileSync(DESTINO, `${JSON.stringify(barrios)}\n`);
  const puntos = barrios.reduce((n, b) => n + b.poligono.length, 0);
  console.log(`Barrios: ${barrios.length}, ${puntos} puntos -> ${DESTINO}`);
} finally {
  await db.cerrar();
}
