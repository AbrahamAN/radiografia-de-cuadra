import type { EstacionCercana, Punto } from '@radiografia/dominio/contrato';
import { LngLatBounds } from 'maplibre-gl';
import contorno from '../../contorno/caba.json';
import { puntoA } from '../../lib/geo';

/**
 * Lo que tapan el buscador y el informe, que flotan sobre el mapa: en una pantalla ancha, la columna de la izquierda; en un
 * teléfono, el buscador con los chips arriba y la hoja del informe abajo. La cámara encuadra solo lo que queda libre.
 */
export function margenesLibres(): { top: number; right: number; bottom: number; left: number } {
  return window.innerWidth >= 1024 ? { top: 72, right: 48, bottom: 48, left: 456 } : { top: 250, right: 32, bottom: 200, left: 32 };
}

/** El rectángulo que contiene el círculo del radio (y la estación, si hay) alrededor de un lugar. */
export function limitesDe(centro: Punto, radioMetros: number, estacion?: EstacionCercana): LngLatBounds {
  const norte = puntoA(centro, radioMetros, 0);
  const sur = puntoA(centro, radioMetros, 180);
  const este = puntoA(centro, radioMetros, 90);
  const oeste = puntoA(centro, radioMetros, 270);
  const limites = new LngLatBounds([oeste.lon, sur.lat], [este.lon, norte.lat]);
  if (estacion) limites.extend([estacion.punto.lon, estacion.punto.lat]);
  return limites;
}

/** El encuadre de toda la Ciudad: el rectángulo de sus polígonos. */
export function limitesDeLaCiudad(): LngLatBounds {
  const limites = new LngLatBounds();
  for (const poligono of contorno.geometry.coordinates) for (const [lon, lat] of poligono[0]!) limites.extend([lon!, lat!]);
  return limites;
}
