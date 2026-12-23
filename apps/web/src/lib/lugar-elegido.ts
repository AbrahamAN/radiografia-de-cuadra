import type { Punto } from '@radiografia/dominio/contrato';
import contorno from '../contorno/caba.json';
import { puntoEnPoligonos } from './geo';

/** Decimales de un punto elegido: 5 son ~1 m. La API redondea igual, y así dos clics casi iguales comparten el informe. */
export const DECIMALES_DEL_PUNTO = 5;

const COORDENADA = /^-?\d{1,3}(\.\d{1,12})?$/;
const POLIGONOS = contorno.geometry.coordinates as unknown as number[][][][];

/** Un punto de la URL: los dos números tienen que ser decimales simples. Si no, se ignora (no se muestra el informe de otro lado). */
export function puntoDeUrl(lat: string | null, lon: string | null): Punto | null {
  if (lat === null || lon === null || !COORDENADA.test(lat) || !COORDENADA.test(lon)) return null;
  return { lat: Number(lat), lon: Number(lon) };
}

const redondear = (n: number): number => Number(n.toFixed(DECIMALES_DEL_PUNTO));

/** Los clics se redondean a 5 decimales: la URL es corta y la caché compartida rinde más. */
export const redondearPunto = (p: Punto): Punto => ({ lat: redondear(p.lat), lon: redondear(p.lon) });

/** ¿Cae dentro del contorno de la Ciudad? (el contorno está simplificado a ~40 m: sirve para no gastar un pedido, no para medir). */
export const estaEnLaCiudad = (p: Punto): boolean => puntoEnPoligonos(p, POLIGONOS);

export const coordenadasEnTexto = (p: Punto): string => `${p.lat.toFixed(5)}, ${p.lon.toFixed(5)}`;
