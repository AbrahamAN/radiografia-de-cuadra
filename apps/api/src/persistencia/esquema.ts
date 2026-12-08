/**
 * Esquema PostGIS. Todas las geometrías son `geography(…,4326)`; las distancias se calculan
 * sobre la esfera (use_spheroid = false) para coincidir con el Haversine del dominio.
 */
export const ESQUEMA: readonly string[] = [
  'CREATE EXTENSION IF NOT EXISTS postgis',

  `CREATE TABLE IF NOT EXISTS delito (
     id serial PRIMARY KEY,
     fecha date,
     tipo text NOT NULL,
     subtipo text,
     geom geography(Point, 4326) NOT NULL
   )`,
  'CREATE INDEX IF NOT EXISTS delito_geom_idx ON delito USING gist (geom)',

  `CREATE TABLE IF NOT EXISTS reclamo_ruido (
     id serial PRIMARY KEY,
     fecha date,
     categoria text NOT NULL,
     geom geography(Point, 4326) NOT NULL
   )`,
  'CREATE INDEX IF NOT EXISTS reclamo_ruido_geom_idx ON reclamo_ruido USING gist (geom)',

  `CREATE TABLE IF NOT EXISTS sector_anegamiento (
     id serial PRIMARY KEY,
     clasif text NOT NULL,
     geom geography(MultiPolygon, 4326) NOT NULL
   )`,
  'CREATE INDEX IF NOT EXISTS sector_anegamiento_geom_idx ON sector_anegamiento USING gist (geom)',

  `CREATE TABLE IF NOT EXISTS estacion_subte (
     id serial PRIMARY KEY,
     nombre text NOT NULL,
     linea text NOT NULL,
     geom geography(Point, 4326) NOT NULL
   )`,

  // El límite se guarda una sola vez, con el borde ya calculado.
  `CREATE TABLE IF NOT EXISTS limite_caba (
     id int PRIMARY KEY DEFAULT 1 CHECK (id = 1),
     geom geography(MultiPolygon, 4326) NOT NULL,
     borde geography(MultiLineString, 4326) NOT NULL
   )`,

  `CREATE TABLE IF NOT EXISTS grilla_ciudad (
     id serial PRIMARY KEY,
     geom geography(Point, 4326) NOT NULL
   )`,
  `CREATE TABLE IF NOT EXISTS grilla_conteo (
     punto_id int NOT NULL REFERENCES grilla_ciudad (id) ON DELETE CASCADE,
     radio_m int NOT NULL,
     delitos int NOT NULL,
     ruido int NOT NULL,
     circulo_completo boolean NOT NULL,
     PRIMARY KEY (punto_id, radio_m)
   )`,
  'CREATE INDEX IF NOT EXISTS grilla_conteo_radio_idx ON grilla_conteo (radio_m) WHERE circulo_completo',

  `CREATE TABLE IF NOT EXISTS carga_meta (
     fuente text PRIMARY KEY,
     bytes bigint,
     sha256 text,
     filas int,
     descartadas int,
     cargado_en timestamptz NOT NULL DEFAULT now()
   )`,
  `CREATE TABLE IF NOT EXISTS universo (
     clave text PRIMARY KEY,
     valor jsonb NOT NULL
   )`,
];

/** Tablas que la carga vacía y vuelve a llenar (en este orden, por las claves foráneas). */
export const TABLAS_DE_DATOS: readonly string[] = [
  'grilla_conteo',
  'grilla_ciudad',
  'limite_caba',
  'estacion_subte',
  'sector_anegamiento',
  'reclamo_ruido',
  'delito',
  'universo',
  'carga_meta',
];
