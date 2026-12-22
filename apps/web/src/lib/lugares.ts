import type { EstacionCercana, Punto } from '@radiografia/dominio/contrato';
import { categoriaDe, type IdCategoria } from './categorias';
import { distanciaM } from './geo';

/** Un comercio o servicio cerca del lugar elegido. */
export interface Lugar {
  /** Estable entre consultas: categoría, nombre y posición. */
  id: string;
  categoria: IdCategoria;
  /** Puede faltar: en OpenStreetMap muchos comercios no tienen nombre cargado. */
  nombre: string | null;
  punto: Punto;
  distanciaMetros: number;
}

/** Lo mínimo que usamos de una feature de MapLibre (`querySourceFeatures`): sirve también para datos de prueba. */
export interface FeaturePoi {
  properties?: { name?: unknown; class?: unknown; subclass?: unknown } | null;
  geometry?: { type?: string; coordinates?: unknown } | null;
}

/** Cerca de una estación de la API (authoritativa), el punto de OpenStreetMap de la misma estación no se repite. */
export const DISTANCIA_MISMA_ESTACION_M = 150;

function puntoDe(f: FeaturePoi): Punto | null {
  if (f.geometry?.type !== 'Point' || !Array.isArray(f.geometry.coordinates)) return null;
  const [lon, lat] = f.geometry.coordinates as unknown[];
  if (typeof lon !== 'number' || typeof lat !== 'number' || !Number.isFinite(lon) || !Number.isFinite(lat)) return null;
  return { lat, lon };
}

const nombreLimpio = (n: unknown): string | null => {
  if (typeof n !== 'string') return null;
  const limpio = n.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120);
  return limpio === '' ? null : limpio;
};

/**
 * De las features de la capa `poi` que hay cargadas a los lugares que caen dentro del radio.
 * `querySourceFeatures` devuelve el mismo punto una vez por cada tesela cargada (y en más de un nivel de zoom): se deduplica
 * por categoría, nombre y posición (a ~1 m). Quedan ordenados del más cercano al más lejano.
 */
export function extraerLugares(
  features: readonly FeaturePoi[],
  centro: Punto,
  radioMetros: number,
  estacion?: Pick<EstacionCercana, 'punto'> | undefined,
): Lugar[] {
  const vistos = new Set<string>();
  const lugares: Lugar[] = [];
  for (const f of features) {
    const categoria = categoriaDe(f.properties ?? {});
    const punto = puntoDe(f);
    if (!categoria || !punto) continue;
    const distanciaMetros = distanciaM(centro, punto);
    if (distanciaMetros > radioMetros) continue;
    if (categoria.id === 'subte' && estacion && distanciaM(estacion.punto, punto) <= DISTANCIA_MISMA_ESTACION_M) continue;
    const nombre = nombreLimpio(f.properties?.name);
    const id = `${categoria.id}|${nombre ?? ''}|${punto.lat.toFixed(5)}|${punto.lon.toFixed(5)}`;
    if (vistos.has(id)) continue;
    vistos.add(id);
    lugares.push({ id, categoria: categoria.id, nombre, punto, distanciaMetros });
  }
  return lugares.sort((a, b) => a.distanciaMetros - b.distanciaMetros || a.id.localeCompare(b.id));
}

/** Cuántos lugares hay de cada categoría. */
export function contarPorCategoria(lugares: readonly Lugar[]): Partial<Record<IdCategoria, number>> {
  const cuenta: Partial<Record<IdCategoria, number>> = {};
  for (const l of lugares) cuenta[l.categoria] = (cuenta[l.categoria] ?? 0) + 1;
  return cuenta;
}

/** Zoom mínimo con el que las teselas ya traen todos los comercios: más lejos, la capa los filtra por importancia. */
export const ZOOM_MINIMO_DE_LUGARES = 14;
