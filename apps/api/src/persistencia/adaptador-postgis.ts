import {
  TIPOS_DELITO_POR_DEFECTO,
  type CategoriaRuido,
  type ClasificacionAnegamiento,
  type ConsultasCiudad,
  type ConteoDelitos,
  type ConteoRuido,
  type EstacionCercana,
  type Punto,
  type ResultadoInundaciones,
  type TipoDelito,
  type UniversoCiudad,
} from '@radiografia/dominio';
import type { Db } from './db';

/** Punto como geography. Longitud y latitud siempre van como parámetros, nunca dentro del texto SQL. */
const PUNTO = (lon: string, lat: string): string => `ST_SetSRID(ST_MakePoint(${lon}::float8, ${lat}::float8), 4326)::geography`;

/**
 * Implementa el puerto ConsultasCiudad con SQL sobre PostGIS.
 * Todas las distancias usan use_spheroid = false: es la misma esfera que el Haversine del dominio.
 * Ningún texto del usuario llega a la consulta: solo números y listas fijas, siempre como parámetros.
 */
export class AdaptadorPostgis implements ConsultasCiudad {
  constructor(private readonly db: Db) {}

  async universo(): Promise<UniversoCiudad> {
    const { rows } = await this.db.query<{ clave: string; valor: Record<string, number> }>(
      "SELECT clave, valor FROM universo WHERE clave IN ('delitos', 'ruido')",
    );
    const delitos = rows.find((r) => r.clave === 'delitos')?.valor;
    const ruido = rows.find((r) => r.clave === 'ruido')?.valor;
    return {
      delitos: {
        filas: delitos?.['filas'] ?? 0,
        descartadas: delitos?.['descartadas'] ?? 0,
        validas: delitos?.['validas'] ?? 0,
      },
      ruido: { filas: ruido?.['filas'] ?? 0, sinUbicacion: ruido?.['sinUbicacion'] ?? 0 },
    };
  }

  async contarDelitos(centro: Punto, radioMetros: number): Promise<ConteoDelitos> {
    const { rows } = await this.db.query<{ tipo: TipoDelito; n: number }>(
      `SELECT tipo, count(*)::int AS n
         FROM delito
        WHERE tipo = ANY($3::text[])
          AND ST_DWithin(geom, ${PUNTO('$1', '$2')}, $4::float8, false)
        GROUP BY tipo`,
      [centro.lon, centro.lat, [...TIPOS_DELITO_POR_DEFECTO], radioMetros],
    );
    const porTipo: Partial<Record<TipoDelito, number>> = {};
    let total = 0;
    for (const r of rows) {
      porTipo[r.tipo] = r.n;
      total += r.n;
    }
    return { total, porTipo };
  }

  async contarRuido(centro: Punto, radioMetros: number): Promise<ConteoRuido> {
    const { rows } = await this.db.query<{ categoria: CategoriaRuido; n: number }>(
      `SELECT categoria, count(*)::int AS n
         FROM reclamo_ruido
        WHERE ST_DWithin(geom, ${PUNTO('$1', '$2')}, $3::float8, false)
        GROUP BY categoria`,
      [centro.lon, centro.lat, radioMetros],
    );
    const porCategoria: Partial<Record<CategoriaRuido, number>> = {};
    let total = 0;
    for (const r of rows) {
      porCategoria[r.categoria] = r.n;
      total += r.n;
    }
    return { total, porCategoria };
  }

  async evaluarInundaciones(centro: Punto): Promise<ResultadoInundaciones> {
    const { rows } = await this.db.query<{ clasif: ClasificacionAnegamiento; distancia: number }>(
      `SELECT clasif, ST_Distance(geom, ${PUNTO('$1', '$2')}, false)::float8 AS distancia
         FROM sector_anegamiento
        ORDER BY distancia, id
        LIMIT 1`,
      [centro.lon, centro.lat],
    );
    const mejor = rows[0];
    if (!mejor) return { dentroDeSector: false, clasif: null, distanciaASectorMetros: null };
    return {
      dentroDeSector: mejor.distancia === 0,
      clasif: mejor.clasif,
      distanciaASectorMetros: mejor.distancia,
    };
  }

  async estacionesMasCercanas(centro: Punto, cantidad: number): Promise<EstacionCercana[]> {
    const { rows } = await this.db.query<{ nombre: string; linea: string; distancia: number; lon: number; lat: number }>(
      `SELECT nombre, linea, ST_Distance(geom, ${PUNTO('$1', '$2')}, false)::float8 AS distancia,
              ST_X(geom::geometry)::float8 AS lon, ST_Y(geom::geometry)::float8 AS lat
         FROM estacion_subte
        ORDER BY distancia, id
        LIMIT $3::int`,
      [centro.lon, centro.lat, cantidad],
    );
    return rows.map((r) => ({ nombre: r.nombre, linea: r.linea, distanciaMetros: r.distancia, punto: { lat: r.lat, lon: r.lon } }));
  }

  async circuloCompleto(centro: Punto, radioMetros: number): Promise<boolean> {
    const { rows } = await this.db.query<{ completo: boolean }>(
      `SELECT (ST_Covers(geom::geometry, ST_SetSRID(ST_MakePoint($1::float8, $2::float8), 4326))
               AND NOT ST_DWithin(borde, ${PUNTO('$1', '$2')}, $3::float8, false)) AS completo
         FROM limite_caba`,
      [centro.lon, centro.lat, radioMetros],
    );
    return rows[0]?.completo ?? false;
  }

  async conteosGrilla(radioMetros: number): Promise<{ delitos: number[]; ruido: number[] }> {
    const { rows } = await this.db.query<{ delitos: number; ruido: number }>(
      `SELECT delitos, ruido FROM grilla_conteo WHERE radio_m = $1::int AND circulo_completo ORDER BY punto_id`,
      [radioMetros],
    );
    return { delitos: rows.map((r) => r.delitos), ruido: rows.map((r) => r.ruido) };
  }
}
