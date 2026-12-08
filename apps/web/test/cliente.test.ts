import { afterEach, describe, expect, it, vi } from 'vitest';
import { ErrorDeApi, pedirInforme } from '../src/api/cliente';
import { informeReal, respuestaJson } from './ayudas';

const traerCon = (respuesta: () => Response | Promise<Response>): typeof fetch => (async () => respuesta()) as unknown as typeof fetch;
const pedir = (traer: typeof fetch, extra = {}) => pedirInforme({ direccion: 'Av. Corrientes 1234', radio: 300, traer, ...extra });

/** Un fetch que nunca responde y rechaza con el motivo de la señal cuando se aborta. */
const traerColgado = (): typeof fetch =>
  ((_u: string, init: RequestInit) =>
    new Promise((_ok, rechazar) => {
      // Igual que el fetch real: con la señal ya cancelada rechaza al instante.
      if (init.signal!.aborted) return rechazar(init.signal!.reason);
      init.signal!.addEventListener('abort', () => rechazar(init.signal!.reason));
    })) as unknown as typeof fetch;

afterEach(() => vi.useRealTimers());

describe('pedirInforme', () => {
  it('devuelve el informe validado y arma la URL con la dirección codificada', async () => {
    let url = '';
    const traer = (async (u: string) => {
      url = u;
      return respuestaJson(informeReal());
    }) as unknown as typeof fetch;
    const informe = await pedirInforme({ direccion: 'Av. Corrientes 1234 & más', radio: 200, traer, urlBase: 'https://api.test' });
    expect(informe.radioMetros).toBe(300);
    expect(url).toBe('https://api.test/v1/informe?direccion=Av.+Corrientes+1234+%26+m%C3%A1s&radio=200');
  });

  it('una clave nueva en la respuesta no rompe la web (modo tolerante)', async () => {
    const conExtra = { ...informeReal(), campoNuevo: 1 };
    await expect(pedir(traerCon(() => respuestaJson(conExtra)))).resolves.toBeDefined();
  });

  it('una respuesta a la que le falta algo es RESPUESTA_INVALIDA', async () => {
    const roto = { ...informeReal() } as Record<string, unknown>;
    delete roto['indicadores'];
    await expect(pedir(traerCon(() => respuestaJson(roto)))).rejects.toMatchObject({ codigo: 'RESPUESTA_INVALIDA' });
  });

  it('un 200 con JSON inválido es RESPUESTA_INVALIDA', async () => {
    await expect(pedir(traerCon(() => new Response('<html>no es json</html>', { status: 200 })))).rejects.toMatchObject({
      codigo: 'RESPUESTA_INVALIDA',
    });
  });

  it('un 502 con cuerpo HTML de un proxy es ERROR_INTERNO, sin texto técnico', async () => {
    const e = (await pedir(traerCon(() => new Response('<html>Bad Gateway</html>', { status: 502 }))).catch((x: ErrorDeApi) => x)) as ErrorDeApi;
    expect(e.codigo).toBe('ERROR_INTERNO');
    expect(e.message).not.toMatch(/Bad Gateway|html/i);
  });

  it.each([
    ['DIRECCION_NO_ENCONTRADA', 404],
    ['DIRECCION_FUERA_DE_CABA', 422],
    ['GEOCODIFICADOR_NO_DISPONIBLE', 503],
    ['PARAMETRO_INVALIDO', 400],
    ['RADIO_INVALIDO', 400],
    ['RUTA_NO_ENCONTRADA', 404],
    ['ERROR_INTERNO', 500],
  ])('el error %s de la API conserva su código', async (codigo, estado) => {
    await expect(pedir(traerCon(() => respuestaJson({ codigo, mensaje: 'x' }, { status: estado })))).rejects.toMatchObject({ codigo });
  });

  it('un código de error que no conocemos es ERROR_INTERNO', async () => {
    await expect(pedir(traerCon(() => respuestaJson({ codigo: 'INVENTADO', mensaje: 'x' }, { status: 400 })))).rejects.toMatchObject({
      codigo: 'ERROR_INTERNO',
    });
  });

  it('LIMITE_DE_USO_EXCEDIDO trae la espera que dice Retry-After', async () => {
    const cuerpo = { codigo: 'LIMITE_DE_USO_EXCEDIDO', mensaje: 'x' };
    const e = (await pedir(traerCon(() => respuestaJson(cuerpo, { status: 429, headers: { 'retry-after': '42' } }))).catch((x: ErrorDeApi) => x)) as ErrorDeApi;
    expect(e.codigo).toBe('LIMITE_DE_USO_EXCEDIDO');
    expect(e.reintentarEnSegundos).toBe(42);
  });

  it('sin Retry-After (CORS no lo expone) o con un valor raro, espera 60 s', async () => {
    const cuerpo = { codigo: 'LIMITE_DE_USO_EXCEDIDO', mensaje: 'x' };
    for (const cabecera of [undefined, 'abc', '-5', '0', '1.5']) {
      const init = { status: 429, ...(cabecera === undefined ? {} : { headers: { 'retry-after': cabecera } }) };
      const e = (await pedir(traerCon(() => respuestaJson(cuerpo, init))).catch((x: ErrorDeApi) => x)) as ErrorDeApi;
      expect(e.reintentarEnSegundos, `Retry-After ${String(cabecera)}`).toBe(60);
    }
  });

  it('red caída o CORS bloqueado (fetch lanza TypeError) es SIN_CONEXION', async () => {
    const traer = (async () => {
      throw new TypeError('Failed to fetch');
    }) as unknown as typeof fetch;
    await expect(pedir(traer)).rejects.toMatchObject({ codigo: 'SIN_CONEXION' });
  });

  it('si la persona cancela, se lanza el AbortError original y no un error para mostrar', async () => {
    const control = new AbortController();
    const promesa = pedir(traerColgado(), { senal: control.signal });
    control.abort();
    const e = (await promesa.catch((x: Error) => x)) as Error;
    expect(e).not.toBeInstanceOf(ErrorDeApi);
    expect(e.name).toBe('AbortError');
  });

  it('una señal ya cancelada se trata como cancelación', async () => {
    const control = new AbortController();
    control.abort();
    const e = (await pedir(traerColgado(), { senal: control.signal }).catch((x: Error) => x)) as Error;
    expect(e).not.toBeInstanceOf(ErrorDeApi);
    expect(e.name).toBe('AbortError');
  });

  it('el tiempo máximo corta el pedido y se distingue de una cancelación: TIEMPO_AGOTADO', async () => {
    vi.useFakeTimers();
    const promesa = pedir(traerColgado(), { timeoutMs: 20_000 }).catch((x: ErrorDeApi) => x);
    await vi.advanceTimersByTimeAsync(20_001);
    expect(await promesa).toMatchObject({ codigo: 'TIEMPO_AGOTADO' });
  });

  it('un pedido que responde a tiempo no deja el reloj corriendo', async () => {
    vi.useFakeTimers();
    await pedir(traerCon(() => respuestaJson(informeReal())), { timeoutMs: 20_000 });
    expect(vi.getTimerCount()).toBe(0);
  });
});
