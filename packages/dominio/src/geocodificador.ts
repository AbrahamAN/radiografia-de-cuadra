import { ErrorDominio } from './errores';
import { RECTANGULO_CABA } from './geo';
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
  const r = (typeof respuesta === 'object' && respuesta !== null ? respuesta : {}) as RespuestaUsig;
  const lista = Array.isArray(r.direccionesNormalizadas) ? r.direccionesNormalizadas : [];
  if (lista.length === 0) {
    throw new ErrorDominio('DIRECCION_NO_ENCONTRADA', mensajeSeguro(r.errorMessage) ?? 'No se encontró la dirección.');
  }
  const deCaba = lista.find((d) => d?.cod_partido === 'caba');
  if (!deCaba) {
    throw new ErrorDominio('DIRECCION_FUERA_DE_CABA', 'La dirección no está en la Ciudad Autónoma de Buenos Aires.');
  }
  const lon = aNumero(deCaba.coordenadas?.x);
  const lat = aNumero(deCaba.coordenadas?.y);
  if (lon === null || lat === null || !enZonaDeCaba(lat, lon)) {
    throw new ErrorDominio('DIRECCION_NO_ENCONTRADA', 'La dirección no tiene coordenadas válidas.');
  }
  return { direccion: deCaba.direccion ?? '', punto: { lat, lon } };
}

/** Un número finito, o null. Number('') y Number(null) valen 0: una coordenada vacía nunca puede ser el punto (0,0). */
function aNumero(valor: unknown): number | null {
  if (typeof valor === 'number') return Number.isFinite(valor) ? valor : null;
  if (typeof valor === 'string' && valor.trim() !== '') {
    const n = Number(valor);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

/** Margen de 0,02° (~2 km) alrededor del rectángulo de CABA: descarta basura, no recorta la Ciudad. */
function enZonaDeCaba(lat: number, lon: number): boolean {
  const m = 0.02;
  return lat >= RECTANGULO_CABA.latMin - m && lat <= RECTANGULO_CABA.latMax + m && lon >= RECTANGULO_CABA.lonMin - m && lon <= RECTANGULO_CABA.lonMax + m;
}

/** El mensaje de USIG se le muestra a la persona: solo texto, sin caracteres de control y acotado. */
function mensajeSeguro(mensaje: unknown): string | null {
  if (typeof mensaje !== 'string') return null;
  const limpio = mensaje.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 200);
  return limpio === '' ? null : limpio;
}

/** Texto que se manda al geocodificador: siempre acotado a CABA. */
export function consultaParaUsig(direccion: string): string {
  const limpia = direccion.trim().replace(/\s+/g, ' ');
  return /,\s*caba$/i.test(limpia) ? limpia : `${limpia}, CABA`;
}
