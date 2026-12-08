import {
  consultaParaUsig,
  ErrorDominio,
  interpretarRespuestaUsig,
  type DireccionResuelta,
  type Geocodificador,
} from '@radiografia/dominio';
import { CacheLru } from '../comun/cache-lru';

/** URL fija: quien consulta nunca elige el host ni la ruta. */
const URL_USIG = 'https://servicios.usig.buenosaires.gob.ar/normalizar/';

export interface OpcionesUsig {
  traer?: typeof fetch;
  timeoutMs?: number;
  /** Consultas simultáneas a USIG. */
  concurrencia?: number;
  /** Consultas por minuto, en total (todas las IP). */
  maximoPorMinuto?: number;
  /** Consultas esperando turno; si se llena, se rechaza en lugar de acumular. */
  maximoEnCola?: number;
  maximoBytes?: number;
  cacheMaximo?: number;
  cacheTtlMs?: number;
  /** Cuánto se recuerda que una dirección no existe (evita repetir la consulta a USIG). */
  cacheNegativoTtlMs?: number;
  ahora?: () => number;
}

const noDisponible = (motivo: string): ErrorDominio =>
  new ErrorDominio('GEOCODIFICADOR_NO_DISPONIBLE', `El servicio de direcciones no está disponible (${motivo}). Probá de nuevo en un rato.`);

/**
 * Geocodifica con el normalizador de USIG respetando la guía de BA Data: sin ráfagas ni descargas paralelas.
 * Caché de 24 h, una sola consulta en vuelo por dirección, cola global acotada, tiempo de espera de 5 s,
 * sin seguir redirecciones y con tope de tamaño de la respuesta.
 */
export class AdaptadorUsig implements Geocodificador {
  private readonly traer: typeof fetch;
  private readonly timeoutMs: number;
  private readonly concurrencia: number;
  private readonly maximoPorMinuto: number;
  private readonly maximoEnCola: number;
  private readonly maximoBytes: number;
  private readonly ahora: () => number;
  private readonly cache: CacheLru<DireccionResuelta>;
  private readonly noEncontradas: CacheLru<ErrorDominio>;
  private readonly enVuelo = new Map<string, Promise<DireccionResuelta>>();
  private readonly esperando: (() => void)[] = [];
  private activas = 0;
  private marcas: number[] = [];

  constructor(opciones: OpcionesUsig = {}) {
    this.traer = opciones.traer ?? fetch;
    this.timeoutMs = opciones.timeoutMs ?? 5_000;
    this.concurrencia = opciones.concurrencia ?? 2;
    this.maximoPorMinuto = opciones.maximoPorMinuto ?? 60;
    this.maximoEnCola = opciones.maximoEnCola ?? 10;
    this.maximoBytes = opciones.maximoBytes ?? 1_000_000;
    this.ahora = opciones.ahora ?? Date.now;
    this.cache = new CacheLru(opciones.cacheMaximo ?? 1_000, opciones.cacheTtlMs ?? 24 * 60 * 60 * 1000, this.ahora);
    this.noEncontradas = new CacheLru(opciones.cacheMaximo ?? 1_000, opciones.cacheNegativoTtlMs ?? 5 * 60 * 1000, this.ahora);
  }

  async geocodificar(direccion: string): Promise<DireccionResuelta> {
    const consulta = consultaParaUsig(direccion);
    const clave = consulta.toLowerCase();

    const guardada = this.cache.get(clave);
    if (guardada) return guardada;
    const inexistente = this.noEncontradas.get(clave);
    if (inexistente) throw inexistente;

    const enCurso = this.enVuelo.get(clave);
    if (enCurso) return enCurso;

    const promesa = this.consultar(consulta).then(
      (r) => {
        this.cache.set(clave, r);
        return r;
      },
      (error: unknown) => {
        // Solo "no existe" se recuerda: una caída de USIG no debe quedar guardada.
        if (error instanceof ErrorDominio && error.codigo === 'DIRECCION_NO_ENCONTRADA') this.noEncontradas.set(clave, error);
        throw error;
      },
    );
    this.enVuelo.set(clave, promesa);
    try {
      return await promesa;
    } finally {
      this.enVuelo.delete(clave);
    }
  }

  private async consultar(consulta: string): Promise<DireccionResuelta> {
    await this.tomarTurno();
    try {
      // Se cuenta recién cuando la consulta va a salir a la red: las rechazadas por la cola no gastan el tope.
      this.registrarConsulta();
      const url = `${URL_USIG}?direccion=${encodeURIComponent(consulta)}&geocodificar=true`;
      let cuerpo: unknown;
      try {
        const respuesta = await this.traer(url, {
          redirect: 'error',
          signal: AbortSignal.timeout(this.timeoutMs),
          headers: { accept: 'application/json' },
        });
        if (!respuesta.ok) throw new Error(`HTTP ${respuesta.status}`);
        cuerpo = JSON.parse(await this.leerAcotado(respuesta));
      } catch (error) {
        if (error instanceof ErrorDominio) throw error;
        throw noDisponible((error as Error).name === 'TimeoutError' ? 'tiempo agotado' : 'falló la consulta');
      }
      return interpretarRespuestaUsig(cuerpo);
    } finally {
      this.soltarTurno();
    }
  }

  /** Tope global de consultas por minuto, sin esperar: si se pasa, se rechaza. */
  private registrarConsulta(): void {
    const ahora = this.ahora();
    this.marcas = this.marcas.filter((t) => ahora - t < 60_000);
    if (this.marcas.length >= this.maximoPorMinuto) throw noDisponible('demasiadas consultas');
    this.marcas.push(ahora);
  }

  private tomarTurno(): Promise<void> {
    if (this.activas < this.concurrencia) {
      this.activas++;
      return Promise.resolve();
    }
    if (this.esperando.length >= this.maximoEnCola) return Promise.reject(noDisponible('cola llena'));
    return new Promise((resolver) => this.esperando.push(resolver));
  }

  private soltarTurno(): void {
    const siguiente = this.esperando.shift();
    if (siguiente) siguiente();
    else this.activas--;
  }

  private async leerAcotado(respuesta: Response): Promise<string> {
    const declarado = Number(respuesta.headers.get('content-length') ?? 0);
    if (declarado > this.maximoBytes) throw new Error('respuesta demasiado grande');
    if (!respuesta.body) return respuesta.text();
    const lector = respuesta.body.getReader();
    const trozos: Uint8Array[] = [];
    let total = 0;
    for (;;) {
      const { done, value } = await lector.read();
      if (done) break;
      total += value.byteLength;
      if (total > this.maximoBytes) {
        await lector.cancel();
        throw new Error('respuesta demasiado grande');
      }
      trozos.push(value);
    }
    return Buffer.concat(trozos).toString('utf8');
  }
}
