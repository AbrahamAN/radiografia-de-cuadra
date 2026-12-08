import {
  generarGrilla,
  limiteDesdePoligonos,
  prepararRuido,
  RADIOS_PERMITIDOS_M,
  TIPOS_DELITO_POR_DEFECTO,
  ubicacionValida,
  type Delito,
  type Estacion,
  type Poligono,
  type Reclamo,
  type SectorAnegamiento,
} from '@radiografia/dominio';
import type { Db, DbTransaccional } from '../persistencia/db';
import { ESQUEMA, TABLAS_DE_DATOS } from '../persistencia/esquema';

export interface DelitoCrudo extends Delito {
  fecha?: string | null;
  subtipo?: string | null;
}

export interface MetaFuente {
  fuente: string;
  bytes?: number | null;
  sha256?: string | null;
  filas?: number | null;
  descartadas?: number | null;
}

export interface DatosParaCargar {
  /** Límite de la Ciudad: unión de las comunas, sin anillos interiores. */
  limite: readonly Poligono[];
  delitos: Iterable<DelitoCrudo>;
  reclamos: Iterable<Reclamo>;
  sectores: readonly SectorAnegamiento[];
  estaciones: readonly Estacion[];
  metas?: readonly MetaFuente[];
}

export interface ResumenCarga {
  delitos: { filas: number; descartadas: number; validas: number; guardadas: number };
  ruido: { filas: number; sinUbicacion: number; guardadas: number };
  sectores: number;
  estaciones: number;
  grilla: { puntos: number; circuloCompleto: Record<number, number> };
}

const LOTE = 10_000;

export async function crearEsquema(db: DbTransaccional): Promise<void> {
  for (const sentencia of ESQUEMA) await db.exec(sentencia);
}

/**
 * Vacía y vuelve a llenar todas las tablas de datos dentro de una transacción.
 * Correrla dos veces con los mismos datos deja la base idéntica.
 */
export async function cargarEnBase(
  db: DbTransaccional,
  datos: DatosParaCargar,
  /** Se llama antes de confirmar: si lanza, la transacción se deshace y la base queda como estaba. */
  verificar?: (resumen: ResumenCarga) => void,
): Promise<ResumenCarga> {
  await crearEsquema(db);
  return db.transaccion(async (tx) => {
    for (const tabla of TABLAS_DE_DATOS) await tx.query(`DELETE FROM ${tabla}`);

    const limite = limiteDesdePoligonos(datos.limite);
    await tx.query(
      `INSERT INTO limite_caba (id, geom, borde)
       SELECT 1, g::geography, ST_Multi(ST_Boundary(g))::geography
         FROM (SELECT ST_Multi(ST_SetSRID(ST_GeomFromGeoJSON($1), 4326)) AS g) t`,
      [JSON.stringify({ type: 'MultiPolygon', coordinates: datos.limite })],
    );

    // Delitos: se guardan los 6 tipos con ubicación válida; el universo informado es el de los 4 por defecto.
    const porDefecto = new Set<string>(TIPOS_DELITO_POR_DEFECTO);
    const universoDelitos = { filas: 0, descartadas: 0, validas: 0 };
    let loteDelitos: { fecha: string | null; tipo: string; subtipo: string | null; lon: number; lat: number }[] = [];
    let delitosGuardados = 0;
    const vaciarDelitos = async (): Promise<void> => {
      if (loteDelitos.length === 0) return;
      await tx.query(
        `INSERT INTO delito (fecha, tipo, subtipo, geom)
         SELECT f, t, s, ST_SetSRID(ST_MakePoint(lo, la), 4326)::geography
           FROM unnest($1::date[], $2::text[], $3::text[], $4::float8[], $5::float8[]) AS u(f, t, s, lo, la)`,
        [
          loteDelitos.map((d) => d.fecha),
          loteDelitos.map((d) => d.tipo),
          loteDelitos.map((d) => d.subtipo),
          loteDelitos.map((d) => d.lon),
          loteDelitos.map((d) => d.lat),
        ],
      );
      delitosGuardados += loteDelitos.length;
      loteDelitos = [];
    };
    let totalDelitos = 0;
    for (const d of datos.delitos) {
      totalDelitos++;
      const punto = ubicacionValida(d, limite);
      const esDefecto = porDefecto.has(d.tipo);
      if (esDefecto) universoDelitos.filas++;
      if (!punto) {
        if (esDefecto) universoDelitos.descartadas++;
        continue;
      }
      if (esDefecto) universoDelitos.validas++;
      loteDelitos.push({ fecha: d.fecha ?? null, tipo: d.tipo, subtipo: d.subtipo ?? null, lon: punto.lon, lat: punto.lat });
      if (loteDelitos.length >= LOTE) await vaciarDelitos();
    }
    await vaciarDelitos();

    // Ruido: ventana 2025, categorías de ruido, con ubicación y dentro del límite.
    const ruido = prepararRuido(datos.reclamos, undefined, limite);
    for (let i = 0; i < ruido.validos.length; i += LOTE) {
      const lote = ruido.validos.slice(i, i + LOTE);
      await tx.query(
        `INSERT INTO reclamo_ruido (fecha, categoria, geom)
         SELECT f, c, ST_SetSRID(ST_MakePoint(lo, la), 4326)::geography
           FROM unnest($1::date[], $2::text[], $3::float8[], $4::float8[]) AS u(f, c, lo, la)`,
        [lote.map((r) => r.fechaIngreso), lote.map((r) => r.categoria), lote.map((r) => r.punto.lon), lote.map((r) => r.punto.lat)],
      );
    }

    for (const sector of datos.sectores) {
      await tx.query(
        `INSERT INTO sector_anegamiento (clasif, geom)
         VALUES ($1, ST_Multi(ST_SetSRID(ST_GeomFromGeoJSON($2), 4326))::geography)`,
        [sector.clasif, JSON.stringify({ type: 'MultiPolygon', coordinates: sector.poligonos })],
      );
    }
    for (const e of datos.estaciones) {
      await tx.query(
        `INSERT INTO estacion_subte (nombre, linea, geom)
         VALUES ($1, $2, ST_SetSRID(ST_MakePoint($3::float8, $4::float8), 4326)::geography)`,
        [e.nombre, e.linea, e.punto.lon, e.punto.lat],
      );
    }

    // Grilla de la ciudad y conteos por radio.
    const puntos = generarGrilla(datos.limite);
    for (let i = 0; i < puntos.length; i += LOTE) {
      const lote = puntos.slice(i, i + LOTE);
      await tx.query(
        `INSERT INTO grilla_ciudad (geom)
         SELECT ST_SetSRID(ST_MakePoint(lo, la), 4326)::geography
           FROM unnest($1::float8[], $2::float8[]) AS u(lo, la)`,
        [lote.map((p) => p.lon), lote.map((p) => p.lat)],
      );
    }
    const circuloCompleto: Record<number, number> = {};
    for (const radio of RADIOS_PERMITIDOS_M) {
      await tx.query(
        `INSERT INTO grilla_conteo (punto_id, radio_m, delitos, ruido, circulo_completo)
         SELECT g.id, $1::int,
                (SELECT count(*)::int FROM delito d
                  WHERE d.tipo = ANY($2::text[]) AND ST_DWithin(d.geom, g.geom, $1::float8, false)),
                (SELECT count(*)::int FROM reclamo_ruido r
                  WHERE ST_DWithin(r.geom, g.geom, $1::float8, false)),
                NOT ST_DWithin(l.borde, g.geom, $1::float8, false)
           FROM grilla_ciudad g CROSS JOIN limite_caba l`,
        [radio, [...TIPOS_DELITO_POR_DEFECTO]],
      );
      const { rows } = await tx.query<{ n: number }>(
        'SELECT count(*)::int AS n FROM grilla_conteo WHERE radio_m = $1::int AND circulo_completo',
        [radio],
      );
      circuloCompleto[radio] = rows[0]?.n ?? 0;
    }

    await tx.query(`INSERT INTO universo (clave, valor) VALUES ('delitos', $1::jsonb), ('ruido', $2::jsonb)`, [
      JSON.stringify(universoDelitos),
      JSON.stringify({ filas: ruido.filas, sinUbicacion: ruido.sinUbicacion }),
    ]);
    // Totales por fuente (para /v1/fuentes). Los calcula la propia carga, dentro de la misma transacción:
    // delitos y ruido cuentan lo que entró al universo, no todo el archivo de origen.
    const calculados: Record<string, { filas: number; descartadas: number }> = {
      delitos: { filas: totalDelitos, descartadas: totalDelitos - delitosGuardados },
      ruido: { filas: ruido.filas, descartadas: ruido.filas - ruido.validos.length },
      inundaciones: { filas: datos.sectores.length, descartadas: 0 },
      subte: { filas: datos.estaciones.length, descartadas: 0 },
    };
    for (const m of datos.metas ?? []) {
      const c = calculados[m.fuente];
      await tx.query(
        'INSERT INTO carga_meta (fuente, bytes, sha256, filas, descartadas) VALUES ($1, $2, $3, $4, $5)',
        [m.fuente, m.bytes ?? null, m.sha256 ?? null, c?.filas ?? m.filas ?? null, c?.descartadas ?? m.descartadas ?? null],
      );
    }

    const resumen: ResumenCarga = {
      delitos: { ...universoDelitos, guardadas: delitosGuardados },
      ruido: { filas: ruido.filas, sinUbicacion: ruido.sinUbicacion, guardadas: ruido.validos.length },
      sectores: datos.sectores.length,
      estaciones: datos.estaciones.length,
      grilla: { puntos: puntos.length, circuloCompleto },
    };
    verificar?.(resumen);
    return resumen;
  });
}

export type { Db };
