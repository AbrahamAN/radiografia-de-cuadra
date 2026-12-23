import { ErrorDominio, RADIO_POR_DEFECTO_M, RECTANGULO_CABA, type Punto } from '@radiografia/dominio';
import type { ConsultaDeInforme } from './consulta-de-informe';

/** `direccion` llega de la URL: puede faltar, repetirse (array) o ser un objeto. Solo se acepta un texto razonable. */
export function leerDireccion(valor: unknown, maximo: number): string {
  if (typeof valor !== 'string') {
    throw new ErrorDominio('PARAMETRO_INVALIDO', 'Falta el parámetro "direccion" (un solo texto).');
  }
  const direccion = valor.trim().replace(/\s+/g, ' ');
  if (direccion === '') throw new ErrorDominio('PARAMETRO_INVALIDO', 'El parámetro "direccion" está vacío.');
  if (direccion.length > maximo) {
    throw new ErrorDominio('PARAMETRO_INVALIDO', `El parámetro "direccion" no puede pasar de ${maximo} caracteres.`);
  }
  return direccion;
}

/** Decimales de las coordenadas: 5 son ~1 m. Redondear hace que dos clics casi iguales compartan caché. */
export const DECIMALES_COORDENADA = 5;

const COORDENADA = /^-?\d{1,3}(\.\d{1,12})?$/;

/**
 * `lat` y `lon` llegan juntos o ninguno. Son texto decimal simple (nada de 1e1 ni de NaN) y tienen que caer
 * cerca de la Ciudad: un error de tipeo (lat y lon al revés, 0,0) se rechaza antes de tocar la base.
 */
export function leerPunto(lat: unknown, lon: unknown): Punto {
  if (typeof lat !== 'string' || typeof lon !== 'string' || !COORDENADA.test(lat) || !COORDENADA.test(lon)) {
    throw new ErrorDominio('PARAMETRO_INVALIDO', 'Los parámetros "lat" y "lon" tienen que ser números decimales, uno solo de cada uno.');
  }
  const latitud = Number(lat);
  const longitud = Number(lon);
  const margen = 0.02;
  const { latMin, latMax, lonMin, lonMax } = RECTANGULO_CABA;
  if (latitud < latMin - margen || latitud > latMax + margen || longitud < lonMin - margen || longitud > lonMax + margen) {
    throw new ErrorDominio('DIRECCION_FUERA_DE_CABA', 'El punto no está en la Ciudad Autónoma de Buenos Aires.');
  }
  const redondear = (n: number): number => Number(n.toFixed(DECIMALES_COORDENADA));
  return { lat: redondear(latitud), lon: redondear(longitud) };
}

/**
 * Qué consulta llegó: `direccion`, o `lat` y `lon`, nunca las dos cosas ni ninguna. Un solo lugar decide la forma de la consulta,
 * así el controlador no conoce las reglas y un tipo de consulta nuevo se agrega acá y en el servicio.
 */
export function leerConsulta(
  query: { direccion: unknown; lat: unknown; lon: unknown },
  maximoDireccion: number,
): ConsultaDeInforme {
  const porPunto = query.lat !== undefined || query.lon !== undefined;
  if (porPunto && query.direccion !== undefined) {
    throw new ErrorDominio('PARAMETRO_INVALIDO', 'Mandá "direccion" o "lat" y "lon", no las dos cosas.');
  }
  return porPunto
    ? { tipo: 'punto', punto: leerPunto(query.lat, query.lon) }
    : { tipo: 'direccion', direccion: leerDireccion(query.direccion, maximoDireccion) };
}

/** `radio` es opcional; si viene, tiene que ser un entero. Que sea uno de los permitidos lo valida el dominio. */
export function leerRadio(valor: unknown): number {
  if (valor === undefined) return RADIO_POR_DEFECTO_M;
  if (typeof valor !== 'string' || !/^\d{1,5}$/.test(valor)) {
    throw new ErrorDominio('RADIO_INVALIDO', 'El parámetro "radio" tiene que ser un número entero de metros.');
  }
  return Number(valor);
}
