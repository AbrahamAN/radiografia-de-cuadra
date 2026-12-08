import { execFileSync } from 'node:child_process';
import { createServer, type Server } from 'node:http';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { cargarEnBase } from '../src/carga/base';
import { AdaptadorPostgis } from '../src/persistencia/adaptador-postgis';
import { RepositorioFuentesSql } from '../src/persistencia/repositorio-fuentes';
import { datosDeLaCiudadDePrueba, geocodificadorFalso } from './ayudas/app';
import { crearBaseDePrueba } from './ayudas/pglite';

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/**
 * Prueba el archivo que realmente se despliega: se empaqueta con esbuild, se importa como lo hace Vercel
 * (un solo archivo con las dependencias externas) y se le hacen pedidos HTTP. Si el empaquetado se rompe
 * (un import que no se resuelve, un decorador mal compilado), falla acá y no en el deploy.
 */
describe('función de Vercel (el paquete que se despliega)', () => {
  let modulo: typeof import('../src/vercel');
  let base: Awaited<ReturnType<typeof crearBaseDePrueba>>;
  let servidor: Server;
  let geocodificador: ReturnType<typeof geocodificadorFalso>;

  beforeAll(async () => {
    execFileSync(process.execPath, ['scripts/empaquetar.mjs'], { cwd: RAIZ, stdio: 'pipe' });
    modulo = (await import(/* @vite-ignore */ pathToFileURL(resolve(RAIZ, 'dist/vercel.mjs')).href)) as typeof import('../src/vercel');
    base = await crearBaseDePrueba();
    await cargarEnBase(base, datosDeLaCiudadDePrueba());
    geocodificador = geocodificadorFalso();
    const manejador = modulo.crearManejador(() => ({
      consultas: new AdaptadorPostgis(base),
      geocodificador,
      repositorioFuentes: new RepositorioFuentesSql(base),
      comprobarBase: async () => true,
      configuracion: { limiteDeUso: { pedidos: 1000, ventanaMs: 60_000 } },
    }));
    servidor = createServer((req, res) => void manejador(req, res));
  }, 120_000);
  afterAll(async () => {
    servidor?.close();
    await base?.cerrar();
  });

  it('exporta la función por defecto y la fábrica de dependencias', () => {
    expect(typeof modulo.default).toBe('function');
    expect(typeof modulo.crearManejador).toBe('function');
    expect(typeof modulo.dependenciasDesdeEntorno).toBe('function');
  });

  it('atiende el informe con la misma respuesta que en desarrollo', async () => {
    const r = await request(servidor).get('/v1/informe').query({ direccion: 'Santa Fe 1234' });
    expect(r.status).toBe(200);
    expect(r.body.indicadores.delitos.conteo.total).toBe(2);
    expect(r.body.indicadores.subte.estaciones[0].punto).toEqual({ lat: -34.595, lon: -58.41 });
  });

  it('el informe bueno se puede guardar en la CDN, con caducidad; los errores, no', async () => {
    const bueno = await request(servidor).get('/v1/informe').query({ direccion: 'Santa Fe 1234' });
    expect(bueno.headers['cache-control']).toBe('public, max-age=300, s-maxage=3600, stale-while-revalidate=86400');
    for (const [ruta, query] of [
      ['/v1/informe', {}],
      ['/v1/informe', { direccion: 'x 1', radio: '175' }],
      ['/v1/nada', {}],
    ] as const) {
      const error = await request(servidor).get(ruta).query(query);
      expect(error.status, ruta).toBeGreaterThanOrEqual(400);
      expect(error.headers['cache-control'], ruta).toBeUndefined();
    }
  });

  it('sirve /v1/salud, /v1/fuentes y la documentación', async () => {
    expect((await request(servidor).get('/v1/salud')).body).toEqual({ estado: 'ok', base: 'ok' });
    expect((await request(servidor).get('/v1/fuentes')).status).toBe(200);
    expect((await request(servidor).get('/docs-json')).body.paths).toHaveProperty('/v1/informe');
    expect((await request(servidor).get('/docs')).status).toBe(200);
  });

  it('mantiene los encabezados de seguridad y no revela el framework', async () => {
    const r = await request(servidor).get('/v1/salud');
    expect(r.headers['x-content-type-options']).toBe('nosniff');
    expect(r.headers['x-powered-by']).toBeUndefined();
  });

  it('crea la aplicación una sola vez por instancia, no por pedido', async () => {
    const fabrica = vi.fn(() => ({
      consultas: new AdaptadorPostgis(base),
      geocodificador: geocodificadorFalso(),
      repositorioFuentes: new RepositorioFuentesSql(base),
      comprobarBase: async () => true,
    }));
    const otro = createServer((req, res) => void modulo.crearManejador(fabrica)(req, res));
    // Un manejador nuevo por pedido sería otra instancia; acá se comprueba uno solo atendiendo varios.
    const unico = modulo.crearManejador(fabrica);
    const s = createServer((req, res) => void unico(req, res));
    await Promise.all([request(s).get('/v1/salud'), request(s).get('/v1/salud'), request(s).get('/v1/salud')]);
    expect(fabrica).toHaveBeenCalledTimes(1);
    s.close();
    otro.close();
  });

  it('si falta DATABASE_URL responde un 500 genérico (sin revelar nada) y vuelve a intentar en el pedido siguiente', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    let intentos = 0;
    const manejador = modulo.crearManejador(() => {
      intentos++;
      if (intentos === 1) throw new Error('Falta DATABASE_URL: postgres://usuario:clave@host/db');
      return {
        consultas: new AdaptadorPostgis(base),
        geocodificador: geocodificadorFalso(),
        repositorioFuentes: new RepositorioFuentesSql(base),
        comprobarBase: async () => true,
      };
    });
    const s = createServer((req, res) => void manejador(req, res));
    const primero = await request(s).get('/v1/salud');
    expect(primero.status).toBe(500);
    expect(primero.body.codigo).toBe('ERROR_INTERNO');
    expect(JSON.stringify(primero.body)).not.toMatch(/postgres|clave|DATABASE_URL/);
    expect((await request(s).get('/v1/salud')).status).toBe(200); // se recuperó
    s.close();
  });

  it('dependenciasDesdeEntorno exige DATABASE_URL', () => {
    expect(() => modulo.dependenciasDesdeEntorno({})).toThrow('Falta DATABASE_URL');
  });
});
