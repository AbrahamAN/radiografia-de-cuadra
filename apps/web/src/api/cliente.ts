import {
  CODIGOS_ERROR,
  ESQUEMA_ERROR,
  ESQUEMA_INFORME,
  validarContraEsquema,
  type CodigoError,
  type Informe,
  type Punto,
} from '@radiografia/dominio/contrato';
import { urlApi } from '../config';
import { leerRetryAfter } from '../lib/cuenta-regresiva';

/** Errores de la API más los que solo existen en el navegador. */
export type CodigoErrorWeb = CodigoError | 'SIN_CONEXION' | 'TIEMPO_AGOTADO' | 'RESPUESTA_INVALIDA';

export class ErrorDeApi extends Error {
  constructor(
    readonly codigo: CodigoErrorWeb,
    mensaje = '',
    /** Solo con LIMITE_DE_USO_EXCEDIDO: segundos de espera que dice el servidor (60 si no lo dice). */
    readonly reintentarEnSegundos?: number,
  ) {
    super(mensaje);
    this.name = 'ErrorDeApi';
  }
}

export interface OpcionesPedido {
  /** Se pide por dirección, o por `punto` (un lugar elegido en el mapa). Si hay `punto`, manda el punto. */
  direccion: string;
  punto?: Punto;
  radio: number;
  /** Para cancelar el pedido cuando la persona hace otra búsqueda o cambia el radio. */
  senal?: AbortSignal;
  traer?: typeof fetch;
  /** Prefijo de la API. Por defecto, VITE_API_URL; vacío: mismo origen (en desarrollo, el proxy de Vite). */
  urlBase?: string;
  timeoutMs?: number;
}

export const TIMEOUT_POR_DEFECTO_MS = 20_000;

const esCodigoDeApi = (c: unknown): c is CodigoError => typeof c === 'string' && (CODIGOS_ERROR as readonly string[]).includes(c);

/** Combina la cancelación de la persona con un tiempo máximo. Se distinguen por el nombre del error. */
function conTiempoMaximo(senal: AbortSignal | undefined, timeoutMs: number): { senal: AbortSignal; limpiar: () => void } {
  const control = new AbortController();
  const alAbortar = (): void => control.abort(senal?.reason ?? new DOMException('Cancelado', 'AbortError'));
  if (senal?.aborted) alAbortar();
  else senal?.addEventListener('abort', alAbortar, { once: true });
  const reloj = setTimeout(() => control.abort(new DOMException('Tiempo agotado', 'TimeoutError')), timeoutMs);
  return {
    senal: control.signal,
    limpiar: () => {
      clearTimeout(reloj);
      senal?.removeEventListener('abort', alAbortar);
    },
  };
}

/**
 * Pide el informe y devuelve un `Informe` ya validado contra el contrato (en modo tolerante: una clave nueva
 * que agregue la API no rompe la web; una que falte o cambie de tipo, sí).
 * Lanza `ErrorDeApi` con un código estable; una cancelación lanza el AbortError original.
 */
export async function pedirInforme(opciones: OpcionesPedido): Promise<Informe> {
  const { direccion, punto, radio, senal, traer = fetch, urlBase = urlApi(), timeoutMs = TIMEOUT_POR_DEFECTO_MS } = opciones;
  const consulta: Record<string, string> = punto ? { lat: String(punto.lat), lon: String(punto.lon) } : { direccion };
  const url = `${urlBase}/v1/informe?${new URLSearchParams({ ...consulta, radio: String(radio) })}`;
  const tiempo = conTiempoMaximo(senal, timeoutMs);

  try {
    let respuesta: Response;
    try {
      respuesta = await traer(url, { signal: tiempo.senal, headers: { accept: 'application/json' } });
    } catch (error) {
      if (senal?.aborted) throw error; // lo canceló la persona: no es un error para mostrar
      if ((error as Error).name === 'TimeoutError' || (tiempo.senal.reason as Error | undefined)?.name === 'TimeoutError') {
        throw new ErrorDeApi('TIEMPO_AGOTADO');
      }
      // Red caída, DNS, CORS bloqueado: el navegador lanza un TypeError sin más detalle.
      throw new ErrorDeApi('SIN_CONEXION');
    }

    let cuerpo: unknown;
    try {
      cuerpo = await respuesta.json();
    } catch (error) {
      if (senal?.aborted) throw error;
      if ((tiempo.senal.reason as Error | undefined)?.name === 'TimeoutError') throw new ErrorDeApi('TIEMPO_AGOTADO');
      // JSON inválido, o un cuerpo HTML de un 502 de un proxy.
      throw new ErrorDeApi(respuesta.ok ? 'RESPUESTA_INVALIDA' : 'ERROR_INTERNO');
    }

    if (!respuesta.ok) {
      if (validarContraEsquema(cuerpo, ESQUEMA_ERROR, '$', { tolerante: true }).length === 0) {
        const { codigo, mensaje } = cuerpo as { codigo: string; mensaje: string };
        if (esCodigoDeApi(codigo)) {
          throw new ErrorDeApi(
            codigo,
            mensaje,
            codigo === 'LIMITE_DE_USO_EXCEDIDO' ? leerRetryAfter(respuesta.headers.get('retry-after')) : undefined,
          );
        }
      }
      throw new ErrorDeApi('ERROR_INTERNO');
    }

    if (validarContraEsquema(cuerpo, ESQUEMA_INFORME, '$', { tolerante: true }).length > 0) {
      throw new ErrorDeApi('RESPUESTA_INVALIDA');
    }
    return cuerpo as Informe;
  } finally {
    tiempo.limpiar();
  }
}
