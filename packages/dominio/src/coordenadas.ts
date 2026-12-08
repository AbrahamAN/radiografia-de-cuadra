import proj4 from 'proj4';
import type { Punto } from './tipos';

/**
 * Gauss-Krüger de CABA (POSGAR 2007) con falso este y norte de 100000.
 * Es el sistema plano de x,y de SUACI. Ver docs/fuentes.md.
 */
const DEFINICION_PLANO_CABA =
  '+proj=tmerc +lat_0=-34.6292666666667 +lon_0=-58.4633083333333 +k=1 +x_0=100000 +y_0=100000 +ellps=WGS84 +units=m +no_defs';

const proyeccion = proj4(DEFINICION_PLANO_CABA);

/** Convierte x,y planos (metros) a lon,lat WGS84. */
export function planoALonLat(x: number, y: number): Punto {
  const [lon, lat] = proyeccion.inverse([x, y]) as [number, number];
  return { lat, lon };
}

export function lonLatAPlano(punto: Punto): { x: number; y: number } {
  const [x, y] = proyeccion.forward([punto.lon, punto.lat]) as [number, number];
  return { x, y };
}
