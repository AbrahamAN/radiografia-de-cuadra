import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Poligono, Reclamo } from '@radiografia/dominio';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { descargarArchivos, type ArchivoFuente } from '../src/carga/archivos';
import { cargarEnBase, type DatosParaCargar } from '../src/carga/base';
import { filasCsv, numeroODefecto } from '../src/carga/csv';
import { leerReclamosDeRuido, leerSectoresAnegamiento, leerWktMultiPoligono } from '../src/carga/lectores';
import { unirComunas } from '../src/carga/limite';
import { AdaptadorPostgis } from '../src/persistencia/adaptador-postgis';
import { crearBaseDePrueba } from './ayudas/pglite';

let carpeta: string;
beforeAll(async () => {
  carpeta = await mkdtemp(join(tmpdir(), 'cuadra-'));
});
afterAll(async () => rm(carpeta, { recursive: true, force: true }));

describe('filasCsv', () => {
  it('lee comillas, comas y saltos de línea dentro de un campo, y descarta el BOM', async () => {
    const ruta = join(carpeta, 'a.csv');
    await writeFile(ruta, '﻿a,b,c\r\n1,"x, y",3\r\n4,"línea 1\nlínea 2","di ""hola"""\r\n\r\n');
    const filas: Record<string, string>[] = [];
    for await (const f of filasCsv(ruta)) filas.push(f);
    expect(filas).toEqual([
      { a: '1', b: 'x, y', c: '3' },
      { a: '4', b: 'línea 1\nlínea 2', c: 'di "hola"' },
    ]);
  });

  it('numeroODefecto trata vacío, NULL y NA como ausente', () => {
    expect(numeroODefecto('')).toBeNull();
    expect(numeroODefecto('NULL')).toBeNull();
    expect(numeroODefecto('NA')).toBeNull();
    expect(numeroODefecto('abc')).toBeNull();
    expect(numeroODefecto('-34.5')).toBe(-34.5);
  });
});

describe('leerWktMultiPoligono', () => {
  it('un polígono simple', () => {
    expect(leerWktMultiPoligono('MULTIPOLYGON (((-58.1 -34.1, -58.2 -34.1, -58.2 -34.2, -58.1 -34.1)))')).toEqual([
      [
        [
          [-58.1, -34.1],
          [-58.2, -34.1],
          [-58.2, -34.2],
          [-58.1, -34.1],
        ],
      ],
    ]);
  });

  it('dos polígonos y uno con hueco', () => {
    const wkt =
      'MULTIPOLYGON (((0 0, 4 0, 4 4, 0 0), (1 1, 2 1, 2 2, 1 1)), ((10 10, 11 10, 11 11, 10 10)))';
    const r = leerWktMultiPoligono(wkt);
    expect(r).toHaveLength(2);
    expect(r[0]).toHaveLength(2);
    expect(r[0]![1]).toEqual([
      [1, 1],
      [2, 1],
      [2, 2],
      [1, 1],
    ]);
    expect(r[1]).toHaveLength(1);
  });

  it('rechaza lo que no es un multipolígono', () => {
    expect(() => leerWktMultiPoligono('POINT (1 2)')).toThrow(/no soportado/);
  });
});

describe('lectores de archivos', () => {
  it('leerSectoresAnegamiento normaliza la clasificación aunque venga con encoding roto', async () => {
    const ruta = join(carpeta, 'sectores.csv');
    await writeFile(
      ruta,
      'WKT,Id,Comuna,Clasif\n' +
        '"MULTIPOLYGON (((0 0, 1 0, 1 1, 0 0)))",0,13,"Sector Cr�tico"\n' +
        '"MULTIPOLYGON (((0 0, 1 0, 1 1, 0 0)))",0,10,Sector a monitorear\n',
    );
    const s = await leerSectoresAnegamiento(ruta);
    expect(s.map((x) => x.clasif)).toEqual(['Sector Crítico', 'Sector a monitorear']);
  });

  it('leerSectoresAnegamiento aborta ante una clasificación desconocida', async () => {
    const ruta = join(carpeta, 'sectores-mal.csv');
    await writeFile(ruta, 'WKT,Id,Comuna,Clasif\n"MULTIPOLYGON (((0 0, 1 0, 1 1, 0 0)))",0,1,Otra\n');
    await expect(leerSectoresAnegamiento(ruta)).rejects.toThrow(/La fuente cambió/);
  });

  it('leerReclamosDeRuido reconoce x,y (2026) y long,lat (2025) y solo guarda ruido', async () => {
    const ruido = 'Ruidos molestos provenientes de fuentes fijas de establecimientos que ejerzan actividades económicas.';
    const rutaX = join(carpeta, 's26.csv');
    await writeFile(
      rutaX,
      'prestacion,fecha_ingreso,x,y\n' + `"${ruido}",2026-01-05,102710.892,101340.3936\n` + 'Poda de árboles,2026-01-05,1,2\n',
    );
    const a = await leerReclamosDeRuido(rutaX);
    expect(a.filasLeidas).toBe(2);
    expect(a.reclamos).toHaveLength(1);
    expect(a.reclamos[0]!.punto!.lat).toBeCloseTo(-34.617183, 4);

    const rutaL = join(carpeta, 's25.csv');
    await writeFile(rutaL, 'prestacion,fecha_ingreso,long,lat\n' + `"${ruido}",2025-01-05,102710.892,101340.3936\n` + `"${ruido}",2025-01-06,,\n`);
    const b = await leerReclamosDeRuido(rutaL);
    expect(b.reclamos).toHaveLength(2);
    expect(b.reclamos[1]!.punto).toBeNull();
  });

  it('leerReclamosDeRuido aborta si no reconoce las columnas de ubicación', async () => {
    const ruta = join(carpeta, 'sin-ubicacion.csv');
    await writeFile(ruta, 'prestacion,fecha_ingreso\nX,2025-01-01\n');
    await expect(leerReclamosDeRuido(ruta)).rejects.toThrow(/columnas de ubicación/);
  });
});

describe('descargarArchivos', () => {
  const archivos: ArchivoFuente[] = [{ nombre: 'a.txt', fuente: 'delitos', url: 'https://ejemplo.test/a.txt' }];

  it('reintenta ante 503 y termina guardando el archivo', async () => {
    const dir = join(carpeta, 'descarga-ok');
    let llamadas = 0;
    const traer = (async () => {
      llamadas++;
      return llamadas < 3 ? new Response('no', { status: 503 }) : new Response('contenido');
    }) as typeof fetch;
    const mensajes: string[] = [];
    await descargarArchivos(dir, { archivos, esperaMs: 0, traer, registrar: (m) => mensajes.push(m) });
    expect(llamadas).toBe(3);
    expect(await readFile(join(dir, 'a.txt'), 'utf8')).toBe('contenido');
    expect(mensajes.filter((m) => m.includes('falló'))).toHaveLength(2);
  });

  it('falla con un mensaje claro después de agotar los reintentos', async () => {
    const traer = (async () => new Response('no', { status: 503 })) as typeof fetch;
    await expect(
      descargarArchivos(join(carpeta, 'descarga-mal'), { archivos, reintentos: 2, esperaMs: 0, traer }),
    ).rejects.toThrow(/No se pudo bajar https:\/\/ejemplo\.test\/a\.txt: HTTP 503/);
  });

  it('baja de a un archivo por vez', async () => {
    let enCurso = 0;
    let maximo = 0;
    const traer = (async () => {
      enCurso++;
      maximo = Math.max(maximo, enCurso);
      await new Promise((r) => setTimeout(r, 5));
      enCurso--;
      return new Response('x');
    }) as typeof fetch;
    const varios: ArchivoFuente[] = ['a', 'b', 'c'].map((n) => ({ nombre: `${n}.txt`, fuente: 'delitos', url: `https://ejemplo.test/${n}` }));
    await descargarArchivos(join(carpeta, 'descarga-serie'), { archivos: varios, esperaMs: 0, traer });
    expect(maximo).toBe(1);
  });
});

const cuadro = (lat0: number, lon0: number, lado: number): Poligono => [
  [
    [lon0, lat0],
    [lon0 + lado, lat0],
    [lon0 + lado, lat0 + lado],
    [lon0, lat0 + lado],
    [lon0, lat0],
  ],
];
const LIMITE: Poligono[] = [cuadro(-34.62, -58.42, 0.04)];
const COMERCIAL = 'Ruidos molestos provenientes de fuentes fijas de establecimientos que ejerzan actividades económicas.';

function datosPequenos(): DatosParaCargar {
  const reclamos: Reclamo[] = [
    { prestacion: COMERCIAL, fechaIngreso: '2025-03-03', punto: { lat: -34.6, lon: -58.4 } },
    { prestacion: COMERCIAL, fechaIngreso: '2025-03-04', punto: null },
  ];
  return {
    limite: LIMITE,
    delitos: [
      { tipo: 'Robo', lat: -34.6, lon: -58.4 },
      { tipo: 'Amenazas', lat: -34.6, lon: -58.4 },
      { tipo: 'Hurto', lat: 0, lon: 0 },
    ],
    reclamos,
    sectores: [{ clasif: 'Sector Crítico', poligonos: [cuadro(-34.605, -58.405, 0.004)] }],
    estaciones: [{ nombre: 'Lima', linea: 'A', punto: { lat: -34.6092, lon: -58.3806 } }],
    metas: [{ fuente: 'delitos', bytes: 10, sha256: 'a'.repeat(64), filas: 3, descartadas: 1 }],
  };
}

async function fotografia(db: Awaited<ReturnType<typeof crearBaseDePrueba>>): Promise<unknown> {
  const tablas = ['delito', 'reclamo_ruido', 'sector_anegamiento', 'estacion_subte', 'limite_caba', 'grilla_ciudad', 'grilla_conteo', 'universo'];
  const out: Record<string, unknown> = {};
  for (const t of tablas) out[t] = (await db.query(`SELECT count(*)::int AS n FROM ${t}`)).rows[0];
  out['conteos'] = (
    await db.query('SELECT radio_m, sum(delitos)::int d, sum(ruido)::int r, count(*) FILTER (WHERE circulo_completo)::int c FROM grilla_conteo GROUP BY radio_m ORDER BY radio_m')
  ).rows;
  out['universo'] = (await db.query('SELECT clave, valor FROM universo ORDER BY clave')).rows;
  return out;
}

describe('cargarEnBase', () => {
  it('es idempotente: cargar dos veces deja la base idéntica', async () => {
    const db = await crearBaseDePrueba();
    try {
      await cargarEnBase(db, datosPequenos());
      const primera = await fotografia(db);
      await cargarEnBase(db, datosPequenos());
      expect(await fotografia(db)).toEqual(primera);
      expect((primera as { delito: { n: number } }).delito.n).toBe(2); // los 6 tipos con ubicación válida
    } finally {
      await db.cerrar();
    }
  });

  it('si la verificación falla, la transacción se deshace y queda lo anterior', async () => {
    const db = await crearBaseDePrueba();
    try {
      await cargarEnBase(db, datosPequenos());
      const antes = await fotografia(db);
      const otros = datosPequenos();
      otros.estaciones = [];
      await expect(
        cargarEnBase(db, otros, () => {
          throw new Error('La fuente cambió; revisá docs/fuentes.md.');
        }),
      ).rejects.toThrow(/La fuente cambió/);
      expect(await fotografia(db)).toEqual(antes);
    } finally {
      await db.cerrar();
    }
  });

  it('guarda el universo de los 4 tipos por defecto aunque almacene los 6', async () => {
    const db = await crearBaseDePrueba();
    try {
      const resumen = await cargarEnBase(db, datosPequenos());
      expect(resumen.delitos).toEqual({ filas: 2, descartadas: 1, validas: 1, guardadas: 2 });
      expect(resumen.ruido).toEqual({ filas: 2, sinUbicacion: 1, guardadas: 1 });
      const u = await new AdaptadorPostgis(db).universo();
      expect(u.delitos).toEqual({ filas: 2, descartadas: 1, validas: 1 });
    } finally {
      await db.cerrar();
    }
  });

  it('el adaptador solo manda números como parámetros: nada del usuario entra al texto SQL', async () => {
    const db = await crearBaseDePrueba();
    try {
      await cargarEnBase(db, datosPequenos());
      const consultas: { sql: string; params: readonly unknown[] }[] = [];
      const espiada = {
        query: (sql: string, params?: readonly unknown[]) => {
          consultas.push({ sql, params: params ?? [] });
          return db.query(sql, params);
        },
      };
      const adaptador = new AdaptadorPostgis(espiada as never);
      const centro = { lat: -34.6, lon: -58.4 };
      await adaptador.contarDelitos(centro, 300);
      await adaptador.contarRuido(centro, 300);
      await adaptador.evaluarInundaciones(centro);
      await adaptador.estacionesMasCercanas(centro, 1);
      await adaptador.circuloCompleto(centro, 300);
      await adaptador.conteosGrilla(300);
      expect(consultas.length).toBeGreaterThanOrEqual(6);
      for (const { sql, params } of consultas) {
        expect(sql).not.toContain("'-34");
        expect(sql).not.toMatch(/-58\.\d/);
        expect(sql).not.toMatch(/'/);
        for (const p of params) expect(typeof p === 'number' || Array.isArray(p)).toBe(true);
      }
    } finally {
      await db.cerrar();
    }
  });
});

describe('unirComunas', () => {
  it('une comunas contiguas y descarta las astillas interiores', async () => {
    const db = await crearBaseDePrueba();
    try {
      // Dos mitades de un cuadrado con una rendija entre ellas: al unirlas queda un hueco diminuto.
      const izquierda = cuadro(-34.62, -58.42, 0.02);
      const derecha: Poligono = [
        [
          [-58.4, -34.62],
          [-58.38, -34.62],
          [-58.38, -34.6],
          [-58.4, -34.6],
          [-58.4, -34.62],
        ],
      ];
      // Una comuna con hueco propio simula el sliver.
      const conHueco: Poligono = [
        derecha[0]!,
        [
          [-58.39, -34.61],
          [-58.3899, -34.61],
          [-58.3899, -34.6099],
          [-58.39, -34.6099],
          [-58.39, -34.61],
        ],
      ];
      const { limite, anillosInterioresDescartados } = await unirComunas(db, [[izquierda], [conHueco]]);
      expect(anillosInterioresDescartados).toBeGreaterThanOrEqual(1);
      expect(limite).toHaveLength(1);
      expect(limite[0]).toHaveLength(1); // solo el anillo exterior
    } finally {
      await db.cerrar();
    }
  });
});
