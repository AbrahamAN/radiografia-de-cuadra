import type { Punto } from '@radiografia/dominio/contrato';

const RADIO_TIERRA_M = 6371008.7714;
const A_RADIANES = Math.PI / 180;

/** Punto a `distanciaM` metros de `origen` en el rumbo `rumboGrados` (esfera, como el resto del sistema). */
export function puntoA(origen: Punto, distanciaM: number, rumboGrados: number): Punto {
  const d = distanciaM / RADIO_TIERRA_M;
  const rumbo = rumboGrados * A_RADIANES;
  const lat1 = origen.lat * A_RADIANES;
  const lon1 = origen.lon * A_RADIANES;
  const lat2 = Math.asin(Math.sin(lat1) * Math.cos(d) + Math.cos(lat1) * Math.sin(d) * Math.cos(rumbo));
  const lon2 = lon1 + Math.atan2(Math.sin(rumbo) * Math.sin(d) * Math.cos(lat1), Math.cos(d) - Math.sin(lat1) * Math.sin(lat2));
  return { lat: lat2 / A_RADIANES, lon: lon2 / A_RADIANES };
}

export interface CirculoGeoJson {
  type: 'Feature';
  properties: Record<string, never>;
  geometry: { type: 'Polygon'; coordinates: [number, number][][] };
}

/** Polígono GeoJSON (anillo cerrado) que aproxima el círculo de `radioM` metros alrededor de `centro`. */
export function circuloGeoJson(centro: Punto, radioM: number, pasos = 64): CirculoGeoJson {
  const anillo: [number, number][] = [];
  for (let i = 0; i < pasos; i++) {
    const p = puntoA(centro, radioM, (360 * i) / pasos);
    anillo.push([p.lon, p.lat]);
  }
  anillo.push(anillo[0]!);
  return { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [anillo] } };
}

/** Distancia en metros (Haversine) entre dos puntos. */
export function distanciaM(a: Punto, b: Punto): number {
  const dLat = (b.lat - a.lat) * A_RADIANES;
  const dLon = (b.lon - a.lon) * A_RADIANES;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * A_RADIANES) * Math.cos(b.lat * A_RADIANES) * Math.sin(dLon / 2) ** 2;
  return 2 * RADIO_TIERRA_M * Math.asin(Math.min(1, Math.sqrt(h)));
}
