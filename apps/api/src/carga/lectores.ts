import { readFile } from 'node:fs/promises';
import {
  categoriaDePrestacion,
  reclamoDesdePlano,
  TIPOS_DELITO,
  type Anillo,
  type ClasificacionAnegamiento,
  type Estacion,
  type Poligono,
  type Reclamo,
  type SectorAnegamiento,
  type TipoDelito,
} from '@radiografia/dominio';
import { filasCsv, numeroODefecto } from './csv';
import type { DelitoCrudo } from './base';

const TIPOS_CONOCIDOS = new Set<string>(TIPOS_DELITO);

export class ErrorCarga extends Error {
  constructor(mensaje: string) {
    super(mensaje);
    this.name = 'ErrorCarga';
  }
}

export async function leerDelitos(ruta: string): Promise<DelitoCrudo[]> {
  const delitos: DelitoCrudo[] = [];
  for await (const f of filasCsv(ruta)) {
    const tipo = f['tipo'] ?? '';
    if (!TIPOS_CONOCIDOS.has(tipo)) throw new ErrorCarga(`Tipo de delito desconocido en ${ruta}: "${tipo}". La fuente cambió; revisá docs/fuentes.md.`);
    delitos.push({
      tipo: tipo as TipoDelito,
      lat: numeroODefecto(f['latitud']),
      lon: numeroODefecto(f['longitud']),
      fecha: f['fecha'] || null,
      subtipo: f['subtipo'] || null,
    });
  }
  return delitos;
}

/**
 * Reclamos de SUACI que pueden ser de ruido (el resto no se guarda). Las coordenadas planas están en
 * `x`/`y` (2026) o en `long`/`lat` (2022 a 2025: ahí NO son grados). Ver docs/fuentes.md.
 */
export async function leerReclamosDeRuido(ruta: string): Promise<{ reclamos: Reclamo[]; filasLeidas: number }> {
  const reclamos: Reclamo[] = [];
  let filasLeidas = 0;
  let columnas: { x: string; y: string } | null = null;
  for await (const f of filasCsv(ruta)) {
    filasLeidas++;
    if (!columnas) {
      if ('x' in f && 'y' in f) columnas = { x: 'x', y: 'y' };
      else if ('long' in f && 'lat' in f) columnas = { x: 'long', y: 'lat' };
      else throw new ErrorCarga(`No se reconocen las columnas de ubicación de ${ruta}. La fuente cambió; revisá docs/fuentes.md.`);
    }
    const prestacion = f['prestacion'] ?? '';
    if (categoriaDePrestacion(prestacion) === null) continue;
    reclamos.push(
      reclamoDesdePlano(prestacion, f['fecha_ingreso'] ?? '', numeroODefecto(f[columnas.x]), numeroODefecto(f[columnas.y])),
    );
  }
  return { reclamos, filasLeidas };
}

/** Interpreta un MULTIPOLYGON en WKT: "MULTIPOLYGON (((x y, x y, ...)), ((...)))". */
export function leerWktMultiPoligono(wkt: string): Poligono[] {
  const texto = wkt.trim();
  if (!/^MULTIPOLYGON\s*\(/i.test(texto)) throw new ErrorCarga(`WKT no soportado: ${texto.slice(0, 30)}`);
  const poligonos: Poligono[] = [];
  let profundidad = 0;
  let poligono: Anillo[] = [];
  let anillo: [number, number][] = [];
  let numero = '';
  let par: number[] = [];
  const cerrarNumero = (): void => {
    if (numero !== '') {
      par.push(Number(numero));
      numero = '';
    }
  };
  const cerrarPar = (): void => {
    cerrarNumero();
    if (par.length === 2) anillo.push([par[0]!, par[1]!]);
    par = [];
  };
  for (const c of texto.slice(texto.indexOf('('))) {
    if (c === '(') {
      profundidad++;
      if (profundidad === 3) anillo = [];
      if (profundidad === 2) poligono = [];
    } else if (c === ')') {
      if (profundidad === 3) {
        cerrarPar();
        poligono.push(anillo);
      }
      if (profundidad === 2) poligonos.push(poligono);
      profundidad--;
    } else if (c === ',') cerrarPar();
    else if (c === ' ') cerrarNumero();
    else numero += c;
  }
  return poligonos;
}

export async function leerSectoresAnegamiento(ruta: string): Promise<SectorAnegamiento[]> {
  const sectores: SectorAnegamiento[] = [];
  for await (const f of filasCsv(ruta)) {
    const clasif = (f['Clasif'] ?? '').replace(/�/g, 'í').trim();
    const normalizada: ClasificacionAnegamiento | null = /cr.tico/i.test(clasif)
      ? 'Sector Crítico'
      : /monitorear/i.test(clasif)
        ? 'Sector a monitorear'
        : null;
    if (!normalizada) throw new ErrorCarga(`Clasificación de anegamiento desconocida: "${clasif}". La fuente cambió; revisá docs/fuentes.md.`);
    sectores.push({ clasif: normalizada, poligonos: leerWktMultiPoligono(f['WKT'] ?? '') });
  }
  return sectores;
}

interface FeatureGeoJson {
  properties?: Record<string, unknown>;
  geometry?: { type: string; coordinates: unknown };
}

async function leerGeoJson(ruta: string): Promise<FeatureGeoJson[]> {
  const json = JSON.parse(await readFile(ruta, 'utf8')) as { features?: FeatureGeoJson[] };
  if (!Array.isArray(json.features)) throw new ErrorCarga(`GeoJSON sin features: ${ruta}`);
  return json.features;
}

export async function leerEstaciones(ruta: string): Promise<Estacion[]> {
  return (await leerGeoJson(ruta)).map((f) => {
    const coordenadas = f.geometry?.coordinates as [number, number] | undefined;
    if (f.geometry?.type !== 'Point' || !coordenadas) throw new ErrorCarga('Estación sin punto en el GeoJSON.');
    return {
      nombre: String(f.properties?.['estacion'] ?? ''),
      linea: String(f.properties?.['linea'] ?? ''),
      punto: { lon: coordenadas[0], lat: coordenadas[1] },
    };
  });
}

/** Polígonos de las comunas tal cual vienen (sin unir todavía). */
export async function leerComunas(ruta: string): Promise<Poligono[][]> {
  return (await leerGeoJson(ruta)).map((f) => {
    const g = f.geometry;
    if (g?.type === 'Polygon') return [g.coordinates as Poligono];
    if (g?.type === 'MultiPolygon') return g.coordinates as Poligono[];
    throw new ErrorCarga('Comuna sin polígono en el GeoJSON.');
  });
}
