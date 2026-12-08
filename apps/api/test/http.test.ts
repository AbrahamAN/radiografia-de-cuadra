import { CODIGOS_ERROR, ErrorDominio, RADIOS_PERMITIDOS_M, textosDelInforme } from '@radiografia/dominio';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ESQUEMA_ERROR, ESQUEMA_FUENTES, ESQUEMA_INFORME, ESQUEMA_SALUD, validarContraEsquema } from '../src/http/openapi';
import { crearAppDePrueba, geocodificadorFalso } from './ayudas/app';

describe('GET /v1/informe', () => {
  const geocodificador = geocodificadorFalso();
  let ctx: Awaited<ReturnType<typeof crearAppDePrueba>>;
  beforeAll(async () => {
    ctx = await crearAppDePrueba({ geocodificador });
  });
  afterAll(async () => ctx.cerrar());

  it('devuelve el informe, con la forma que promete el contrato', async () => {
    const r = await request(ctx.app.getHttpServer()).get('/v1/informe').query({ direccion: 'Santa Fe 1234' });
    expect(r.status).toBe(200);
    expect(validarContraEsquema(r.body, ESQUEMA_INFORME)).toEqual([]);
    expect(r.body.radioMetros).toBe(300);
    expect(r.body.direccion).toBe('SANTA FE AV. 1234, CABA');
    expect(r.body.indicadores.delitos.conteo.total).toBe(2); // Robo y Hurto; Lesiones queda a 1,3 km y Amenazas no cuenta por defecto
    expect(r.body.indicadores.ruido.conteo.total).toBe(1);
    // El punto queda al noreste del sector de prueba: la esquina más cercana está a ~144 m.
    expect(r.body.indicadores.inundaciones.resultado.dentroDeSector).toBe(false);
    expect(r.body.indicadores.inundaciones.resultado.clasif).toBe('Sector Crítico');
    expect(r.body.indicadores.inundaciones.resultado.distanciaASectorMetros).toBeGreaterThan(130);
    expect(r.body.indicadores.inundaciones.resultado.distanciaASectorMetros).toBeLessThan(160);
    expect(r.body.indicadores.subte.estaciones[0].nombre).toBe('Retiro'); // ~1,07 km; Lima queda a ~2,1 km
    expect(r.body.atribucion).toContain('BA Data');
    expect(r.headers['x-powered-by']).toBeUndefined();
  });

  it('acepta cada radio permitido y devuelve ese radio', async () => {
    for (const radio of [150, 200, 500]) {
      const r = await request(ctx.app.getHttpServer()).get('/v1/informe').query({ direccion: 'Santa Fe 1234', radio });
      expect(r.status).toBe(200);
      expect(r.body.radioMetros).toBe(radio);
    }
  });

  it('un conteo mayor no aparece con un radio más chico', async () => {
    const chico = await request(ctx.app.getHttpServer()).get('/v1/informe').query({ direccion: 'Santa Fe 1234', radio: 150 });
    const grande = await request(ctx.app.getHttpServer()).get('/v1/informe').query({ direccion: 'Santa Fe 1234', radio: 500 });
    expect(chico.body.indicadores.delitos.conteo.total).toBeLessThanOrEqual(grande.body.indicadores.delitos.conteo.total);
  });

  it('las frases del informe cumplen las reglas de redacción', async () => {
    const r = await request(ctx.app.getHttpServer()).get('/v1/informe').query({ direccion: 'Santa Fe 1234' });
    const frases = textosDelInforme(r.body).join(' ');
    expect(frases).not.toMatch(/tendencia|peligros|tranquil|riesgo de inundaci|\balto\b/i);
  });

  describe.each([
    ['falta direccion', {}, 400, 'PARAMETRO_INVALIDO'],
    ['direccion vacía', { direccion: '   ' }, 400, 'PARAMETRO_INVALIDO'],
    ['direccion demasiado larga', { direccion: 'a'.repeat(201) }, 400, 'PARAMETRO_INVALIDO'],
    ['radio que no es múltiplo de 50', { direccion: 'x 1', radio: '175' }, 400, 'RADIO_INVALIDO'],
    ['radio fuera de rango', { direccion: 'x 1', radio: '1000' }, 400, 'RADIO_INVALIDO'],
    ['radio que no es número', { direccion: 'x 1', radio: 'abc' }, 400, 'RADIO_INVALIDO'],
    ['radio con decimales', { direccion: 'x 1', radio: '300.5' }, 400, 'RADIO_INVALIDO'],
    ['radio negativo', { direccion: 'x 1', radio: '-300' }, 400, 'RADIO_INVALIDO'],
  ])('entrada inválida: %s', (_nombre, query, estado, codigo) => {
    it(`responde ${estado} ${codigo}`, async () => {
      const antes = geocodificador.llamadas.length;
      const r = await request(ctx.app.getHttpServer()).get('/v1/informe').query(query);
      expect(r.status).toBe(estado);
      expect(r.body.codigo).toBe(codigo);
      expect(validarContraEsquema(r.body, ESQUEMA_ERROR)).toEqual([]);
      expect(geocodificador.llamadas.length).toBe(antes); // no se gastó una consulta a USIG
    });
  });

  it('parámetros repetidos (arrays) se rechazan', async () => {
    const dir = await request(ctx.app.getHttpServer()).get('/v1/informe?direccion=a%201&direccion=b%202');
    expect(dir.status).toBe(400);
    expect(dir.body.codigo).toBe('PARAMETRO_INVALIDO');
    const rad = await request(ctx.app.getHttpServer()).get('/v1/informe?direccion=a%201&radio=300&radio=200');
    expect(rad.status).toBe(400);
    expect(rad.body.codigo).toBe('RADIO_INVALIDO');
  });

  it('un texto con SQL no toca la base: el geocodificador lo rechaza y las tablas siguen intactas', async () => {
    const intento = await crearAppDePrueba({
      geocodificador: geocodificadorFalso(new ErrorDominio('DIRECCION_NO_ENCONTRADA', 'No se encontró la dirección.')),
    });
    try {
      const r = await request(intento.app.getHttpServer()).get('/v1/informe').query({ direccion: "'; DROP TABLE delito; --" });
      expect(r.status).toBe(404);
      const { rows } = await intento.db.query<{ n: number }>('SELECT count(*)::int AS n FROM delito');
      expect(rows[0]!.n).toBe(4);
    } finally {
      await intento.cerrar();
    }
  });

  it('repetir la misma consulta no vuelve a llamar a USIG', async () => {
    const g = geocodificadorFalso();
    const c = await crearAppDePrueba({ geocodificador: g });
    try {
      for (let i = 0; i < 3; i++) await request(c.app.getHttpServer()).get('/v1/informe').query({ direccion: 'Santa Fe 1234' });
      expect(g.llamadas).toHaveLength(1);
    } finally {
      await c.cerrar();
    }
  });
});

describe('errores del geocodificador', () => {
  it.each([
    [new ErrorDominio('DIRECCION_NO_ENCONTRADA', 'La calle X no existe a la altura 99999'), 404, 'DIRECCION_NO_ENCONTRADA'],
    [new ErrorDominio('DIRECCION_FUERA_DE_CABA', 'La dirección no está en la Ciudad Autónoma de Buenos Aires.'), 422, 'DIRECCION_FUERA_DE_CABA'],
    [new ErrorDominio('GEOCODIFICADOR_NO_DISPONIBLE', 'El servicio de direcciones no está disponible.'), 503, 'GEOCODIFICADOR_NO_DISPONIBLE'],
  ])('%#: se traduce a su código HTTP', async (error, estado, codigo) => {
    const c = await crearAppDePrueba({ geocodificador: geocodificadorFalso(error) });
    try {
      const r = await request(c.app.getHttpServer()).get('/v1/informe').query({ direccion: 'Algo 1' });
      expect(r.status).toBe(estado);
      expect(r.body.codigo).toBe(codigo);
      expect(r.body.mensaje).toBe(error.message);
      expect(validarContraEsquema(r.body, ESQUEMA_ERROR)).toEqual([]);
    } finally {
      await c.cerrar();
    }
  });

  it('un error inesperado es 500 ERROR_INTERNO y no filtra el texto de la excepción', async () => {
    const c = await crearAppDePrueba({
      geocodificador: geocodificadorFalso(new Error('password=hunter2 host=10.0.0.5 SELECT * FROM secreto')),
    });
    try {
      const r = await request(c.app.getHttpServer()).get('/v1/informe').query({ direccion: 'Algo 1' });
      expect(r.status).toBe(500);
      expect(r.body.codigo).toBe('ERROR_INTERNO');
      expect(JSON.stringify(r.body)).not.toMatch(/hunter2|10\.0\.0\.5|SELECT/);
    } finally {
      await c.cerrar();
    }
  });
});

describe('rutas, fuentes y salud', () => {
  let ctx: Awaited<ReturnType<typeof crearAppDePrueba>>;
  beforeAll(async () => {
    ctx = await crearAppDePrueba();
  });
  afterAll(async () => ctx.cerrar());

  it('una ruta que no existe es RUTA_NO_ENCONTRADA', async () => {
    const r = await request(ctx.app.getHttpServer()).get('/v1/nada');
    expect(r.status).toBe(404);
    expect(r.body.codigo).toBe('RUTA_NO_ENCONTRADA');
  });

  it('/v1/fuentes lista licencias y última carga, sin hashes ni rutas', async () => {
    const r = await request(ctx.app.getHttpServer()).get('/v1/fuentes');
    expect(r.status).toBe(200);
    expect(validarContraEsquema(r.body, ESQUEMA_FUENTES)).toEqual([]);
    expect(r.body.fuentes.map((f: { clave: string }) => f.clave)).toEqual(['delitos', 'ruido', 'inundaciones', 'subte', 'limite']);
    const delitos = r.body.fuentes.find((f: { clave: string }) => f.clave === 'delitos');
    expect(delitos.ultimaCarga).toMatchObject({ filas: 4, descartadas: 0 });
    expect(r.body.fuentes.find((f: { clave: string }) => f.clave === 'subte').ultimaCarga).toBeNull();
    expect(JSON.stringify(r.body)).not.toMatch(/sha256|"bytes"|[A-Za-z]:\\|\/datos\//);
  });

  it('/v1/salud responde ok con la base arriba', async () => {
    const r = await request(ctx.app.getHttpServer()).get('/v1/salud');
    expect(r.status).toBe(200);
    expect(r.body).toEqual({ estado: 'ok', base: 'ok' });
    expect(validarContraEsquema(r.body, ESQUEMA_SALUD)).toEqual([]);
  });

  it('/v1/salud con la base caída es 503 y no da detalles', async () => {
    const c = await crearAppDePrueba({
      comprobarBase: async () => {
        throw new Error('connect ECONNREFUSED 10.1.2.3:5432');
      },
    });
    try {
      const r = await request(c.app.getHttpServer()).get('/v1/salud');
      expect(r.status).toBe(503);
      expect(r.body).toEqual({ estado: 'caido', base: 'caida' });
    } finally {
      await c.cerrar();
    }
  });

  it('el OpenAPI generado describe los endpoints, los radios y todos los códigos de error', async () => {
    const r = await request(ctx.app.getHttpServer()).get('/docs-json');
    expect(r.status).toBe(200);
    expect(Object.keys(r.body.paths).sort()).toEqual(['/v1/fuentes', '/v1/informe', '/v1/salud']);
    const operacion = r.body.paths['/v1/informe'].get;
    const radio = operacion.parameters.find((p: { name: string }) => p.name === 'radio');
    expect(radio.schema.enum).toEqual([...RADIOS_PERMITIDOS_M]);
    const texto = JSON.stringify(r.body);
    for (const codigo of CODIGOS_ERROR) expect(texto).toContain(`"${codigo}"`);
    expect(operacion.responses['200'].content['application/json'].schema.required).toContain('indicadores');
  });
});

describe('límite de uso', () => {
  it('después de 3 pedidos por ventana responde 429 LIMITE_DE_USO_EXCEDIDO con la forma de siempre', async () => {
    const c = await crearAppDePrueba({ configuracion: { limiteDeUso: { pedidos: 3, ventanaMs: 60_000 } } });
    try {
      const estados: number[] = [];
      let ultimo: request.Response | undefined;
      for (let i = 0; i < 5; i++) {
        ultimo = await request(c.app.getHttpServer()).get('/v1/informe').query({ direccion: 'Santa Fe 1234' });
        estados.push(ultimo.status);
      }
      expect(estados).toEqual([200, 200, 200, 429, 429]);
      expect(ultimo!.body.codigo).toBe('LIMITE_DE_USO_EXCEDIDO');
      expect(validarContraEsquema(ultimo!.body, ESQUEMA_ERROR)).toEqual([]);
      // /v1/salud no cuenta para el límite.
      for (let i = 0; i < 6; i++) expect((await request(c.app.getHttpServer()).get('/v1/salud')).status).toBe(200);
    } finally {
      await c.cerrar();
    }
  });

  it('sin TRUST_PROXY, todos los clientes detrás de un proxy comparten la IP: un X-Forwarded-For falso no los separa', async () => {
    const c = await crearAppDePrueba({ configuracion: { limiteDeUso: { pedidos: 2, ventanaMs: 60_000 } } });
    try {
      const estados: number[] = [];
      for (const ip of ['1.1.1.1', '2.2.2.2', '3.3.3.3']) {
        const r = await request(c.app.getHttpServer()).get('/v1/informe').query({ direccion: 'Santa Fe 1234' }).set('X-Forwarded-For', ip);
        estados.push(r.status);
      }
      expect(estados).toEqual([200, 200, 429]);
    } finally {
      await c.cerrar();
    }
  });

  it('con TRUST_PROXY=1 cada cliente real tiene su propio contador', async () => {
    const c = await crearAppDePrueba({ configuracion: { limiteDeUso: { pedidos: 1, ventanaMs: 60_000 }, confiarEnProxy: 1 } });
    try {
      const estados: number[] = [];
      for (const ip of ['1.1.1.1', '2.2.2.2', '1.1.1.1']) {
        const r = await request(c.app.getHttpServer()).get('/v1/informe').query({ direccion: 'Santa Fe 1234' }).set('X-Forwarded-For', ip);
        estados.push(r.status);
      }
      expect(estados).toEqual([200, 200, 429]);
    } finally {
      await c.cerrar();
    }
  });
});

describe('CORS', () => {
  it('sin orígenes configurados no se permite ninguno, tampoco "*"', async () => {
    const c = await crearAppDePrueba();
    try {
      const r = await request(c.app.getHttpServer()).get('/v1/salud').set('Origin', 'https://evil.test');
      expect(r.headers['access-control-allow-origin']).toBeUndefined();
    } finally {
      await c.cerrar();
    }
  });

  it('con una lista, solo responde a esos orígenes', async () => {
    const c = await crearAppDePrueba({ configuracion: { origenesPermitidos: ['https://cuadra.example'] } });
    try {
      const permitido = await request(c.app.getHttpServer()).get('/v1/salud').set('Origin', 'https://cuadra.example');
      expect(permitido.headers['access-control-allow-origin']).toBe('https://cuadra.example');
      const otro = await request(c.app.getHttpServer()).get('/v1/salud').set('Origin', 'https://evil.test');
      expect(otro.headers['access-control-allow-origin']).toBeUndefined();
    } finally {
      await c.cerrar();
    }
  });
});

describe('CORS expone Retry-After', () => {
  it('Access-Control-Expose-Headers incluye Retry-After para un origen permitido', async () => {
    const c = await crearAppDePrueba({ configuracion: { origenesPermitidos: ['https://cuadra.example'] } });
    try {
      const r = await request(c.app.getHttpServer()).get('/v1/salud').set('Origin', 'https://cuadra.example');
      expect(r.headers['access-control-expose-headers']).toMatch(/Retry-After/i);
    } finally {
      await c.cerrar();
    }
  });

  it('el informe trae el punto de la estación más cercana', async () => {
    const c = await crearAppDePrueba();
    try {
      const r = await request(c.app.getHttpServer()).get('/v1/informe').query({ direccion: 'Santa Fe 1234' });
      expect(r.body.indicadores.subte.estaciones[0].punto).toEqual({ lat: -34.595, lon: -58.41 });
    } finally {
      await c.cerrar();
    }
  });
});
