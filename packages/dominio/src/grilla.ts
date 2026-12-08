import { lonLatAPlano, planoALonLat } from './coordenadas';
import { puntoEnPoligono } from './geo';
import type { Poligono, Punto } from './tipos';

export const PASO_GRILLA_M = 250;

/**
 * Puntos de la grilla de la ciudad: múltiplos de `pasoMetros` en el plano Gauss-Krüger de CABA
 * que caen dentro del límite. Método fijo, para que la grilla sea reproducible.
 */
export function generarGrilla(limite: readonly Poligono[], pasoMetros: number = PASO_GRILLA_M): Punto[] {
  let xMin = Infinity;
  let xMax = -Infinity;
  let yMin = Infinity;
  let yMax = -Infinity;
  for (const poligono of limite) {
    const exterior = poligono[0];
    if (!exterior) continue;
    for (const [lon, lat] of exterior) {
      const { x, y } = lonLatAPlano({ lat, lon });
      xMin = Math.min(xMin, x);
      xMax = Math.max(xMax, x);
      yMin = Math.min(yMin, y);
      yMax = Math.max(yMax, y);
    }
  }
  if (!Number.isFinite(xMin)) return [];

  const puntos: Punto[] = [];
  for (let x = Math.ceil(xMin / pasoMetros) * pasoMetros; x <= xMax; x += pasoMetros) {
    for (let y = Math.ceil(yMin / pasoMetros) * pasoMetros; y <= yMax; y += pasoMetros) {
      const punto = planoALonLat(x, y);
      if (limite.some((poligono) => puntoEnPoligono(punto, poligono))) puntos.push(punto);
    }
  }
  return puntos;
}
