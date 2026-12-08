import type { Anillo, Poligono, Punto } from './tipos';

/** Radio de la esfera que usa PostGIS con use_spheroid = false: así el dominio y el SQL miden igual. */
const RADIO_TIERRA_M = 6371008.7714;
const A_RADIANES = Math.PI / 180;

/** Distancia Haversine en metros, sin redondear. */
export function distanciaMetros(a: Punto, b: Punto): number {
  const dLat = (b.lat - a.lat) * A_RADIANES;
  const dLon = (b.lon - a.lon) * A_RADIANES;
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * A_RADIANES) * Math.cos(b.lat * A_RADIANES) * Math.sin(dLon / 2) ** 2;
  return 2 * RADIO_TIERRA_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Un hecho cuenta si la distancia es menor o igual al radio. */
export function dentroDelRadio(centro: Punto, punto: Punto, radioMetros: number): boolean {
  return distanciaMetros(centro, punto) <= radioMetros;
}

function aMetrosLocales(origen: Punto, lon: number, lat: number): [number, number] {
  const x = (lon - origen.lon) * A_RADIANES * RADIO_TIERRA_M * Math.cos(origen.lat * A_RADIANES);
  const y = (lat - origen.lat) * A_RADIANES * RADIO_TIERRA_M;
  return [x, y];
}

function distanciaPuntoSegmento(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax;
  const dy = by - ay;
  const largo2 = dx * dx + dy * dy;
  const t = largo2 === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / largo2));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

/** Distancia en metros del punto al borde de un anillo (plano local alrededor del punto). */
export function distanciaAlAnilloMetros(punto: Punto, anillo: Anillo): number {
  let minima = Infinity;
  for (let i = 0; i < anillo.length - 1; i++) {
    const a = anillo[i]!;
    const b = anillo[i + 1]!;
    const [ax, ay] = aMetrosLocales(punto, a[0], a[1]);
    const [bx, by] = aMetrosLocales(punto, b[0], b[1]);
    minima = Math.min(minima, distanciaPuntoSegmento(0, 0, ax, ay, bx, by));
  }
  return minima;
}

function puntoEnAnillo(punto: Punto, anillo: Anillo): boolean {
  let dentro = false;
  for (let i = 0, j = anillo.length - 1; i < anillo.length; j = i++) {
    const [xi, yi] = anillo[i]!;
    const [xj, yj] = anillo[j]!;
    const cruza = yi > punto.lat !== yj > punto.lat && punto.lon < ((xj - xi) * (punto.lat - yi)) / (yj - yi) + xi;
    if (cruza) dentro = !dentro;
  }
  return dentro;
}

export function puntoEnPoligono(punto: Punto, poligono: Poligono): boolean {
  const [exterior, ...huecos] = poligono;
  if (!exterior || !puntoEnAnillo(punto, exterior)) return false;
  return !huecos.some((hueco) => puntoEnAnillo(punto, hueco));
}

/** 0 si el punto está adentro; si no, distancia al borde más cercano. */
export function distanciaAPoligonoMetros(punto: Punto, poligono: Poligono): number {
  if (puntoEnPoligono(punto, poligono)) return 0;
  return Math.min(...poligono.map((anillo) => distanciaAlAnilloMetros(punto, anillo)));
}

/** Límite de la Ciudad: tiene que poder decir si un punto está adentro y a qué distancia queda el borde. */
export interface Limite {
  contiene(punto: Punto): boolean;
  /** Distancia en metros al borde más cercano (para puntos dentro del límite). */
  distanciaAlBordeMetros(punto: Punto): number;
}

export interface Rectangulo {
  latMin: number;
  latMax: number;
  lonMin: number;
  lonMax: number;
}

/** Rectángulo provisorio de CABA, medido sobre los datos 2025 (ver docs/dominio.md). */
export const RECTANGULO_CABA: Rectangulo = {
  latMin: -34.7055,
  latMax: -34.5265,
  lonMin: -58.5315,
  lonMax: -58.3335,
};

export function limiteRectangular(r: Rectangulo = RECTANGULO_CABA): Limite {
  return {
    contiene: (p) => p.lat >= r.latMin && p.lat <= r.latMax && p.lon >= r.lonMin && p.lon <= r.lonMax,
    distanciaAlBordeMetros: (p) => {
      const anillo: Anillo = [
        [r.lonMin, r.latMin],
        [r.lonMax, r.latMin],
        [r.lonMax, r.latMax],
        [r.lonMin, r.latMax],
        [r.lonMin, r.latMin],
      ];
      return distanciaAlAnilloMetros(p, anillo);
    },
  };
}

export function limiteDesdePoligonos(poligonos: readonly Poligono[]): Limite {
  return {
    contiene: (p) => poligonos.some((poligono) => puntoEnPoligono(p, poligono)),
    distanciaAlBordeMetros: (p) =>
      Math.min(...poligonos.flatMap((poligono) => poligono.map((anillo) => distanciaAlAnilloMetros(p, anillo)))),
  };
}

/** Verdadero si el círculo de ese radio no cruza el borde: distancia estrictamente mayor que el radio, sin tolerancia. */
export function circuloCompleto(centro: Punto, radioMetros: number, limite: Limite): boolean {
  return limite.contiene(centro) && limite.distanciaAlBordeMetros(centro) > radioMetros;
}

/** Tolerancia con la que se descartan puntos fuera de la Ciudad (diferencias de precisión del borde). */
export const TOLERANCIA_LIMITE_M = 50;

/** Descarte de puntos: adentro del límite o a `toleranciaMetros` o menos del borde. */
export function dentroDelLimiteConTolerancia(
  punto: Punto,
  limite: Limite,
  toleranciaMetros: number = TOLERANCIA_LIMITE_M,
): boolean {
  return limite.contiene(punto) || limite.distanciaAlBordeMetros(punto) <= toleranciaMetros;
}

/** Quita los anillos interiores (por ejemplo las astillas entre comunas al unirlas) para que no cuenten como borde. */
export function sinAnillosInteriores(poligonos: readonly Poligono[]): Poligono[] {
  return poligonos.map((p) => (p[0] ? [p[0]] : []));
}
