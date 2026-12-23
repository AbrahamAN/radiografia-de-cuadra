import type { Map as MapaGL } from 'maplibre-gl';
import contorno from '../../contorno/caba.json';
import { CATEGORIAS } from '../../lib/categorias';
import { DENSIDAD_ICONO, dibujarPin } from '../iconos-del-mapa';

export const FUENTE_RADIO = 'radio';
export const FUENTE_LUGARES = 'lugares';
export const CAPA_PINES = 'lugares-icono';
export const CAPA_NOMBRES = 'lugares-nombre';

export const VACIO = { type: 'FeatureCollection', features: [] } as const;

const nombreDeImagen = (id: string): string => `cat-${id}`;
const variable = (nombre: string): string => getComputedStyle(document.documentElement).getPropertyValue(nombre).trim();

/** Los colores del tema vigente, leídos de las variables CSS (los tokens son la única fuente de verdad). */
export interface ColoresDelMapa {
  acento: string;
  superficie: string;
  tinta: string;
  sobreCat: string;
}

export function leerColores(): ColoresDelMapa {
  return {
    acento: variable('--acento') || '#1d5a6b',
    superficie: variable('--superficie') || '#ffffff',
    tinta: variable('--tinta') || '#26221e',
    sobreCat: variable('--sobre-cat') || '#ffffff',
  };
}

/**
 * Lo que se dibuja encima del estilo base cuando este termina de cargar: el contorno de la Ciudad, el círculo del radio y los
 * pines de los comercios (una imagen por categoría, con su color y su pictograma, y una capa de símbolos).
 */
export function agregarCapas(mapa: MapaGL, c: ColoresDelMapa): void {
  // El contorno de la Ciudad: una línea fina y un velo muy suave adentro, para que se vea dónde empieza y termina el informe.
  mapa.addSource('ciudad', { type: 'geojson', data: contorno as never });
  mapa.addLayer({ id: 'ciudad-velo', type: 'fill', source: 'ciudad', paint: { 'fill-color': c.acento, 'fill-opacity': 0.05 } });
  mapa.addLayer({ id: 'ciudad-borde', type: 'line', source: 'ciudad', paint: { 'line-color': c.acento, 'line-width': 1.5, 'line-opacity': 0.7 } });

  mapa.addSource(FUENTE_RADIO, { type: 'geojson', data: VACIO as never });
  mapa.addLayer({ id: 'radio-relleno', type: 'fill', source: FUENTE_RADIO, paint: { 'fill-color': c.acento, 'fill-opacity': 0.12 } });
  mapa.addLayer({ id: 'radio-borde', type: 'line', source: FUENTE_RADIO, paint: { 'line-color': c.acento, 'line-width': 2 } });

  for (const categoria of CATEGORIAS) {
    const pin = dibujarPin(categoria, { relleno: variable(categoria.variable), pictograma: c.sobreCat, aro: c.superficie });
    if (pin) mapa.addImage(nombreDeImagen(categoria.id), pin, { pixelRatio: DENSIDAD_ICONO });
  }
  mapa.addSource(FUENTE_LUGARES, { type: 'geojson', data: VACIO as never });
  mapa.addLayer({
    id: CAPA_PINES,
    type: 'symbol',
    source: FUENTE_LUGARES,
    layout: { 'icon-image': ['concat', 'cat-', ['get', 'cat']], 'icon-allow-overlap': true, 'icon-ignore-placement': true },
  });
  mapa.addLayer({
    id: CAPA_NOMBRES,
    type: 'symbol',
    source: FUENTE_LUGARES,
    minzoom: 16.3,
    layout: {
      'text-field': ['get', 'nombre'],
      'text-font': ['Noto Sans Regular'],
      'text-size': 11,
      'text-anchor': 'top',
      'text-offset': [0, 1.3],
      'text-max-width': 8,
      'text-optional': true,
    },
    paint: { 'text-color': c.tinta, 'text-halo-color': c.superficie, 'text-halo-width': 1.5 },
  });
}
