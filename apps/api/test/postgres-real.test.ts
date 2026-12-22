import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { cargarEnBase } from '../src/carga/base';
import { AdaptadorPostgis } from '../src/persistencia/adaptador-postgis';
import { crearBasePg } from '../src/persistencia/pg';
import { datosDeLaCiudadDePrueba } from './ayudas/app';
import { probarParidad, type BaseParaProbar } from './ayudas/paridad';

/**
 * Contra un PostgreSQL con PostGIS REAL (el de producción), no PGlite. Se saltea sin DATABASE_URL_PRUEBAS.
 * En el CI corre con el servicio postgis/postgis (ver .github/workflows/ci.yml).
 * Borra el esquema `public` de esa base: usá una base descartable.
 */
const URL_BASE = process.env['DATABASE_URL_PRUEBAS'];

async function baseLimpia(): Promise<BaseParaProbar> {
  const db = crearBasePg(URL_BASE!);
  await db.exec('DROP SCHEMA IF EXISTS public CASCADE');
  await db.exec('CREATE SCHEMA public');
  return db;
}

probarParidad('paridad entre un PostgreSQL con PostGIS real y la implementación en memoria', baseLimpia, { saltear: !URL_BASE });

describe.skipIf(!URL_BASE)('PostgreSQL real: carga, transacciones y pool', () => {
  let db: BaseParaProbar;
  beforeAll(async () => {
    db = await baseLimpia();
  });
  afterAll(async () => db.cerrar());

  it('usa un PostGIS real y deja sus funciones disponibles', async () => {
    await cargarEnBase(db, datosDeLaCiudadDePrueba());
    const { rows } = await db.query<{ v: string }>('SELECT postgis_version() AS v');
    expect(rows[0]!.v).toMatch(/^3\./);
  });

  it('cargar dos veces deja la base idéntica (idempotente)', async () => {
    const contar = async (): Promise<number[]> => {
      const out: number[] = [];
      for (const t of ['delito', 'reclamo_ruido', 'grilla_ciudad', 'grilla_conteo']) {
        out.push((await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM ${t}`)).rows[0]!.n);
      }
      return out;
    };
    await cargarEnBase(db, datosDeLaCiudadDePrueba());
    const primera = await contar();
    await cargarEnBase(db, datosDeLaCiudadDePrueba());
    expect(await contar()).toEqual(primera);
  });

  it('si la verificación falla, se deshace todo y queda lo anterior', async () => {
    await cargarEnBase(db, datosDeLaCiudadDePrueba());
    const antes = (await db.query<{ n: number }>('SELECT count(*)::int AS n FROM delito')).rows[0]!.n;
    const otros = datosDeLaCiudadDePrueba();
    otros.delitos = [];
    await expect(
      cargarEnBase(db, otros, () => {
        throw new Error('La fuente cambió');
      }),
    ).rejects.toThrow('La fuente cambió');
    expect((await db.query<{ n: number }>('SELECT count(*)::int AS n FROM delito')).rows[0]!.n).toBe(antes);
  });

  it('un punto elegido en el mapa: adentro del límite pasa y afuera no (círculo de radio 0)', async () => {
    await cargarEnBase(db, datosDeLaCiudadDePrueba());
    const postgis = new AdaptadorPostgis(db);
    expect(await postgis.circuloCompleto({ lat: -34.6, lon: -58.4 }, 0)).toBe(true);
    expect(await postgis.circuloCompleto({ lat: -34.6, lon: -58.43 }, 0)).toBe(false); // al oeste del cuadrado de prueba
    expect(await postgis.circuloCompleto({ lat: -34.6, lon: -58.4 }, 100_000)).toBe(false); // un círculo enorme sí se corta
  });

  it('varias consultas en paralelo (más que las conexiones del pool) terminan bien', async () => {
    await cargarEnBase(db, datosDeLaCiudadDePrueba());
    const postgis = new AdaptadorPostgis(db);
    const centro = { lat: -34.6, lon: -58.4 };
    const resultados = await Promise.all(Array.from({ length: 20 }, () => postgis.contarDelitos(centro, 300)));
    expect(new Set(resultados.map((r) => r.total)).size).toBe(1);
  });
});
