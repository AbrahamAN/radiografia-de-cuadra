import { ErrorDominio } from './errores';
import type { Punto } from './tipos';

export interface DireccionResuelta {
  direccion: string;
  punto: Punto;
}

/** Puerto: el dominio no sabe qué servicio resuelve las direcciones. */
export interface Geocodificador {
  geocodificar(direccion: string): Promise<DireccionResuelta>;
}

interface DireccionUsig {
  direccion?: string;
  cod_partido?: string;
  coordenadas?: { x?: string | number; y?: string | number } | null;
}

interface RespuestaUsig {
  direccionesNormalizadas?: DireccionUsig[];
  errorMessage?: string;
}

/**
 * Interpreta la respuesta del normalizador de USIG.
 * USIG responde HTTP 200 también para errores: el error viene en `errorMessage`.
 * Se queda con el primer resultado de CABA; x es la longitud e y la latitud, a veces como string.
 */
export function interpretarRespuestaUsig(respuesta: unknown): DireccionResuelta {
  const r = (respuesta ?? {}) as RespuestaUsig;
  const lista = r.direccionesNormalizadas ?? [];
  if (lista.length === 0) {
    throw new ErrorDominio('DIRECCION_NO_ENCONTRADA', r.errorMessage ?? 'No se encontró la dirección.');
  }
  const deCaba = lista.find((d) => d.cod_partido === 'caba');
  if (!deCaba) {
    throw new ErrorDominio('DIRECCION_FUERA_DE_CABA', 'La dirección no está en la Ciudad Autónoma de Buenos Aires.');
  }
  const lon = Number(deCaba.coordenadas?.x);
  const lat = Number(deCaba.coordenadas?.y);
  if (!Number.isFinite(lon) || !Number.isFinite(lat)) {
    throw new ErrorDominio('DIRECCION_NO_ENCONTRADA', 'La dirección no tiene coordenadas.');
  }
  return { direccion: deCaba.direccion ?? '', punto: { lat, lon } };
}

/** Texto que se manda al geocodificador: siempre acotado a CABA. */
export function consultaParaUsig(direccion: string): string {
  const limpia = direccion.trim().replace(/\s+/g, ' ');
  return /,\s*caba$/i.test(limpia) ? limpia : `${limpia}, CABA`;
}
