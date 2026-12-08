import { distanciaMetros } from './geo';
import type { Estacion, Punto } from './tipos';

export interface EstacionCercana {
  nombre: string;
  linea: string;
  distanciaMetros: number;
  /** Ubicación de la estación: la web la dibuja en el mapa. */
  punto: Punto;
}

/** Las `cantidad` estaciones más cercanas en línea recta. Estaciones homónimas de distintas líneas son puntos distintos. */
export function estacionesMasCercanas(punto: Punto, estaciones: readonly Estacion[], cantidad = 1): EstacionCercana[] {
  return estaciones
    .map((e) => ({ nombre: e.nombre, linea: e.linea, distanciaMetros: distanciaMetros(punto, e.punto), punto: e.punto }))
    .sort((a, b) => a.distanciaMetros - b.distanciaMetros)
    .slice(0, cantidad);
}
