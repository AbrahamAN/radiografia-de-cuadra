import { describe, expect, it } from 'vitest';
import { AdaptadorUsig } from '../src/geocodificacion/adaptador-usig';
import { CacheLru } from '../src/comun/cache-lru';

const CABA = {
  direccionesNormalizadas: [
    { direccion: 'SANTA FE AV. 1234, CABA', cod_partido: 'caba', coordenadas: { srid: 4326, x: '-58.384750', y: '-34.595701' } },
  ],
};
const json = (cuerpo: unknown, init?: ResponseInit): Response => new Response(JSON.stringify(cuerpo), init);

describe('AdaptadorUsig', () => {
  it('geocodifica y pide siempre a la URL fija, con la dirección codificada y ", CABA"', async () => {
    const urls: string[] = [];
    const usig = new AdaptadorUsig({
      traer: (async (url: string) => {
        urls.push(url);
        return json(CABA);
      }) as unknown as typeof fetch,
    });
    const r = await usig.geocodificar('Santa Fe 1234');
    expect(r.punto).toEqual({ lat: -34.595701, lon: -58.38475 });
    expect(urls).toEqual([
      'https://servicios.usig.buenosaires.gob.ar/normalizar/?direccion=Santa%20Fe%201234%2C%20CABA&geocodificar=true',
    ]);
  });

  it('una dirección con caracteres raros no puede cambiar el host ni agregar parámetros', async () => {
    const urls: string[] = [];
    const usig = new AdaptadorUsig({
      traer: (async (url: string) => {
        urls.push(url);
        return json(CABA);
      }) as unknown as typeof fetch,
    });
    await usig.geocodificar('x&geocodificar=false#@evil.test/../ ?y=1');
    const url = new URL(urls[0]!);
    expect(url.host).toBe('servicios.usig.buenosaires.gob.ar');
    expect([...url.searchParams.keys()]).toEqual(['direccion', 'geocodificar']);
    expect(url.searchParams.get('geocodificar')).toBe('true');
  });

  it('cachea: la segunda consulta no sale a la red', async () => {
    let llamadas = 0;
    const usig = new AdaptadorUsig({
      traer: (async () => {
        llamadas++;
        return json(CABA);
      }) as unknown as typeof fetch,
    });
    await usig.geocodificar('Santa Fe 1234');
    await usig.geocodificar('  santa   FE 1234 ');
    expect(llamadas).toBe(1);
  });

  it('el caché vence a las 24 horas', async () => {
    let ahora = 0;
    let llamadas = 0;
    const usig = new AdaptadorUsig({
      ahora: () => ahora,
      traer: (async () => {
        llamadas++;
        return json(CABA);
      }) as unknown as typeof fetch,
    });
    await usig.geocodificar('Santa Fe 1234');
    ahora = 24 * 60 * 60 * 1000 + 1;
    await usig.geocodificar('Santa Fe 1234');
    expect(llamadas).toBe(2);
  });

  it('consultas simultáneas de la misma dirección comparten una sola llamada', async () => {
    let llamadas = 0;
    const usig = new AdaptadorUsig({
      traer: (async () => {
        llamadas++;
        await new Promise((r) => setTimeout(r, 10));
        return json(CABA);
      }) as unknown as typeof fetch,
    });
    await Promise.all([usig.geocodificar('Santa Fe 1234'), usig.geocodificar('Santa Fe 1234'), usig.geocodificar('santa fe 1234')]);
    expect(llamadas).toBe(1);
  });

  it('nunca hay más consultas simultáneas que la concurrencia máxima', async () => {
    let enCurso = 0;
    let maximo = 0;
    const usig = new AdaptadorUsig({
      concurrencia: 2,
      maximoEnCola: 20,
      traer: (async () => {
        enCurso++;
        maximo = Math.max(maximo, enCurso);
        await new Promise((r) => setTimeout(r, 10));
        enCurso--;
        return json(CABA);
      }) as unknown as typeof fetch,
    });
    await Promise.all(Array.from({ length: 8 }, (_, i) => usig.geocodificar(`Calle ${i} 100`)));
    expect(maximo).toBe(2);
  });

  it('cuando la cola se llena rechaza en lugar de acumular', async () => {
    const usig = new AdaptadorUsig({
      concurrencia: 1,
      maximoEnCola: 1,
      traer: (async () => {
        await new Promise((r) => setTimeout(r, 30));
        return json(CABA);
      }) as unknown as typeof fetch,
    });
    const resultados = await Promise.allSettled(Array.from({ length: 4 }, (_, i) => usig.geocodificar(`Calle ${i} 100`)));
    expect(resultados.filter((r) => r.status === 'fulfilled')).toHaveLength(2);
    const rechazadas = resultados.filter((r): r is PromiseRejectedResult => r.status === 'rejected');
    expect(rechazadas).toHaveLength(2);
    for (const r of rechazadas) expect(r.reason).toMatchObject({ codigo: 'GEOCODIFICADOR_NO_DISPONIBLE' });
  });

  it('respeta el tope global por minuto y vuelve a aceptar pasado el minuto', async () => {
    let ahora = 0;
    const usig = new AdaptadorUsig({
      maximoPorMinuto: 3,
      ahora: () => ahora,
      traer: (async () => json(CABA)) as unknown as typeof fetch,
    });
    for (let i = 0; i < 3; i++) await usig.geocodificar(`Calle ${i} 100`);
    await expect(usig.geocodificar('Calle 9 100')).rejects.toMatchObject({ codigo: 'GEOCODIFICADOR_NO_DISPONIBLE' });
    ahora = 61_000;
    await expect(usig.geocodificar('Calle 9 100')).resolves.toBeDefined();
  });

  it('USIG caído (HTTP 500) o error de red: GEOCODIFICADOR_NO_DISPONIBLE, sin filtrar el detalle', async () => {
    const caido = new AdaptadorUsig({ traer: (async () => new Response('boom secreto', { status: 500 })) as unknown as typeof fetch });
    await expect(caido.geocodificar('Santa Fe 1234')).rejects.toMatchObject({ codigo: 'GEOCODIFICADOR_NO_DISPONIBLE' });
    const red = new AdaptadorUsig({
      traer: (async () => {
        throw new Error('ECONNREFUSED 10.0.0.5');
      }) as unknown as typeof fetch,
    });
    const error = (await red.geocodificar('Santa Fe 1234').catch((e: Error) => e)) as Error;
    expect(error.message).not.toContain('10.0.0.5');
  });

  it('el tiempo de espera corta la consulta', async () => {
    const usig = new AdaptadorUsig({
      timeoutMs: 20,
      traer: ((_url: string, init: RequestInit) =>
        new Promise((_resolver, rechazar) => {
          init.signal!.addEventListener('abort', () => rechazar(init.signal!.reason));
        })) as unknown as typeof fetch,
    });
    await expect(usig.geocodificar('Santa Fe 1234')).rejects.toMatchObject({
      codigo: 'GEOCODIFICADOR_NO_DISPONIBLE',
      message: expect.stringContaining('tiempo agotado'),
    });
  });

  it('una redirección se trata como falla y no se sigue', async () => {
    let opcion: RequestInit | undefined;
    const usig = new AdaptadorUsig({
      traer: (async (_url: string, init: RequestInit) => {
        opcion = init;
        throw new TypeError('redirect mode is set to error');
      }) as unknown as typeof fetch,
    });
    await expect(usig.geocodificar('Santa Fe 1234')).rejects.toMatchObject({ codigo: 'GEOCODIFICADOR_NO_DISPONIBLE' });
    expect(opcion?.redirect).toBe('error');
  });

  it('una respuesta enorme se corta', async () => {
    const enorme = 'x'.repeat(2_000);
    const usig = new AdaptadorUsig({ maximoBytes: 1_000, traer: (async () => new Response(enorme)) as unknown as typeof fetch });
    await expect(usig.geocodificar('Santa Fe 1234')).rejects.toMatchObject({ codigo: 'GEOCODIFICADOR_NO_DISPONIBLE' });
  });

  it('dirección inexistente: DIRECCION_NO_ENCONTRADA con el mensaje de USIG, recordada 5 minutos', async () => {
    let ahora = 0;
    let llamadas = 0;
    const usig = new AdaptadorUsig({
      ahora: () => ahora,
      traer: (async () => {
        llamadas++;
        return json({ direccionesNormalizadas: [], errorMessage: 'La calle CORRIENTES no existe a la altura 99999' });
      }) as unknown as typeof fetch,
    });
    for (let i = 0; i < 3; i++) {
      await expect(usig.geocodificar('Corrientes 99999')).rejects.toMatchObject({
        codigo: 'DIRECCION_NO_ENCONTRADA',
        message: expect.stringContaining('99999'),
      });
    }
    expect(llamadas).toBe(1);
    ahora = 5 * 60 * 1000 + 1;
    await expect(usig.geocodificar('Corrientes 99999')).rejects.toBeDefined();
    expect(llamadas).toBe(2);
  });

  it('una caída de USIG no se recuerda: la consulta siguiente vuelve a intentar', async () => {
    let llamadas = 0;
    const usig = new AdaptadorUsig({
      traer: (async () => {
        llamadas++;
        return llamadas === 1 ? new Response('no', { status: 503 }) : json(CABA);
      }) as unknown as typeof fetch,
    });
    await expect(usig.geocodificar('Santa Fe 1234')).rejects.toMatchObject({ codigo: 'GEOCODIFICADOR_NO_DISPONIBLE' });
    await expect(usig.geocodificar('Santa Fe 1234')).resolves.toBeDefined();
    expect(llamadas).toBe(2);
  });

  it('si la consulta compartida falla, todos los que esperaban reciben el mismo error', async () => {
    let llamadas = 0;
    const usig = new AdaptadorUsig({
      traer: (async () => {
        llamadas++;
        await new Promise((r) => setTimeout(r, 10));
        return new Response('no', { status: 500 });
      }) as unknown as typeof fetch,
    });
    const r = await Promise.allSettled([usig.geocodificar('Santa Fe 1234'), usig.geocodificar('santa fe 1234'), usig.geocodificar('Santa Fe 1234')]);
    expect(llamadas).toBe(1);
    for (const x of r) expect(x).toMatchObject({ status: 'rejected', reason: { codigo: 'GEOCODIFICADOR_NO_DISPONIBLE' } });
  });

  it('después de varias fallas no queda ningún turno ocupado: la cola sigue andando con concurrencia 1', async () => {
    let falla = true;
    const usig = new AdaptadorUsig({
      concurrencia: 1,
      maximoEnCola: 5,
      maximoPorMinuto: 1_000,
      traer: (async () => {
        if (falla) throw new TypeError('fetch failed');
        return json(CABA);
      }) as unknown as typeof fetch,
    });
    for (let i = 0; i < 10; i++) await expect(usig.geocodificar(`Calle ${i} 10`)).rejects.toMatchObject({ codigo: 'GEOCODIFICADOR_NO_DISPONIBLE' });
    falla = false;
    await expect(usig.geocodificar('Santa Fe 1234')).resolves.toBeDefined();
  });

  it('las consultas que rechaza la cola no gastan el tope por minuto', async () => {
    const usig = new AdaptadorUsig({
      concurrencia: 1,
      maximoEnCola: 0,
      maximoPorMinuto: 2,
      traer: (async () => {
        await new Promise((r) => setTimeout(r, 20));
        return json(CABA);
      }) as unknown as typeof fetch,
    });
    const primeras = await Promise.allSettled(Array.from({ length: 6 }, (_, i) => usig.geocodificar(`Calle ${i} 10`)));
    expect(primeras.filter((r) => r.status === 'fulfilled')).toHaveLength(1); // las otras 5 las rechazó la cola
    // Si las rechazadas hubieran gastado el tope, esta segunda consulta (la 2.ª que sale a la red) ya no pasaría.
    await expect(usig.geocodificar('Santa Fe 1234')).resolves.toBeDefined();
  });
});

describe('CacheLru', () => {
  it('descarta lo menos usado cuando llega al máximo', () => {
    const c = new CacheLru<number>(2, 1000);
    c.set('a', 1);
    c.set('b', 2);
    c.get('a');
    c.set('c', 3);
    expect(c.get('b')).toBeUndefined();
    expect(c.get('a')).toBe(1);
    expect(c.get('c')).toBe(3);
    expect(c.tamano).toBe(2);
  });

  it('no crece sin límite con claves aleatorias', () => {
    const c = new CacheLru<number>(100, 1000);
    for (let i = 0; i < 5_000; i++) c.set(`k${i}`, i);
    expect(c.tamano).toBe(100);
  });
});
