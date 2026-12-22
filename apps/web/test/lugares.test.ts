import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { CATEGORIAS, categoriaDe, CATEGORIAS_POR_DEFECTO } from '../src/lib/categorias';
import { distanciaM } from '../src/lib/geo';
import { contarPorCategoria, DISTANCIA_MISMA_ESTACION_M, extraerLugares, type FeaturePoi } from '../src/lib/lugares';

const AQUI = dirname(fileURLToPath(import.meta.url));
const muestra = JSON.parse(readFileSync(resolve(AQUI, 'fixtures/poi-obelisco.json'), 'utf8')) as {
  centro: { lat: number; lon: number };
  features: { propiedades: { name?: string; class: string; subclass: string }; coordenadas: [number, number] }[];
};
const features: FeaturePoi[] = muestra.features.map((f) => ({
  properties: f.propiedades,
  geometry: { type: 'Point', coordinates: f.coordenadas },
}));

const punto = (lat: number, lon: number, clase: string, subclase: string, name?: string): FeaturePoi => ({
  properties: { class: clase, subclass: subclase, ...(name === undefined ? {} : { name }) },
  geometry: { type: 'Point', coordinates: [lon, lat] },
});

describe('categorias', () => {
  it('cada clave clase/subclase pertenece a una sola categoría y cada categoría tiene pictograma y color', () => {
    const claves = CATEGORIAS.flatMap((c) => c.claves);
    expect(new Set(claves).size).toBe(claves.length);
    for (const c of CATEGORIAS) {
      expect(c.icono.length, c.id).toBeGreaterThan(20);
      expect(c.variable, c.id).toMatch(/^--cat-[a-z]+$/);
    }
    expect(new Set(CATEGORIAS.map((c) => c.id)).size).toBe(CATEGORIAS.length);
  });

  it('las claves de la lista salen de los mapas reales: cada categoría aparece en la muestra del Obelisco (salvo las raras)', () => {
    const presentes = new Set(muestra.features.map((f) => `${f.propiedades.class}/${f.propiedades.subclass}`));
    for (const c of CATEGORIAS) expect(c.claves.some((k) => presentes.has(k)), c.id).toBe(true);
  });

  it('clasifica lo que interesa y descarta el resto', () => {
    expect(categoriaDe({ class: 'butcher', subclass: 'butcher' })?.id).toBe('carnicerias');
    expect(categoriaDe({ class: 'grocery', subclass: 'greengrocer' })?.id).toBe('verdulerias');
    expect(categoriaDe({ class: 'bar', subclass: 'nightclub' })?.id).toBe('bares');
    for (const p of [{ class: 'bus', subclass: 'bus_stop' }, { class: 'bollard', subclass: 'bollard' }, { class: 'butcher' }, {}, { class: 1, subclass: 2 }]) {
      expect(categoriaDe(p as never)).toBeNull();
    }
  });

  it('empiezan encendidas las categorías de lo cotidiano y apagadas las muy numerosas', () => {
    expect(CATEGORIAS_POR_DEFECTO).toEqual(['subte', 'supermercados', 'carnicerias', 'verdulerias', 'panaderias', 'farmacias']);
  });
});

describe('extraerLugares con datos reales (800 m del Obelisco)', () => {
  const lugares = extraerLugares(features, muestra.centro, 500);

  it('descarta los duplicados entre teselas: la muestra trae el mismo comercio repetido', () => {
    const sinFiltrar = features.filter((f) => categoriaDe(f.properties ?? {}) !== null).length;
    expect(sinFiltrar).toBeGreaterThan(lugares.length);
    expect(new Set(lugares.map((l) => l.id)).size).toBe(lugares.length);
  });

  it('solo deja lugares dentro del radio, ordenados del más cercano al más lejano', () => {
    expect(lugares.length).toBeGreaterThan(50);
    for (const l of lugares) {
      expect(l.distanciaMetros).toBeLessThanOrEqual(500);
      expect(distanciaM(muestra.centro, l.punto)).toBeCloseTo(l.distanciaMetros, 6);
    }
    const distancias = lugares.map((l) => l.distanciaMetros);
    expect(distancias).toEqual([...distancias].sort((a, b) => a - b));
  });

  it('un radio menor da un subconjunto', () => {
    const chico = extraerLugares(features, muestra.centro, 200);
    expect(chico.length).toBeLessThan(lugares.length);
    const ids = new Set(lugares.map((l) => l.id));
    for (const l of chico) expect(ids.has(l.id)).toBe(true);
  });

  it('encuentra de todo un poco en pleno centro: farmacias, supermercados, bancos, subte', () => {
    const cuenta = contarPorCategoria(lugares);
    for (const id of ['farmacias', 'supermercados', 'bancos', 'comer', 'subte'] as const) expect(cuenta[id] ?? 0, id).toBeGreaterThan(0);
  });
});

describe('extraerLugares: casos puntuales', () => {
  const centro = { lat: -34.6, lon: -58.4 };

  it('ignora lo que no es un punto o no tiene coordenadas válidas, sin romperse', () => {
    const raros: FeaturePoi[] = [
      { properties: { class: 'pharmacy', subclass: 'pharmacy' }, geometry: { type: 'Polygon', coordinates: [] } },
      { properties: { class: 'pharmacy', subclass: 'pharmacy' }, geometry: { type: 'Point', coordinates: ['a', 'b'] } },
      { properties: { class: 'pharmacy', subclass: 'pharmacy' }, geometry: { type: 'Point', coordinates: [NaN, 1] } },
      { properties: { class: 'pharmacy', subclass: 'pharmacy' }, geometry: null },
      { properties: null, geometry: { type: 'Point', coordinates: [-58.4, -34.6] } },
      {},
    ];
    expect(extraerLugares(raros, centro, 500)).toEqual([]);
  });

  it('limpia el nombre: sin caracteres de control ni espacios de más, acotado, y null si queda vacío', () => {
    const [a, b, c] = extraerLugares(
      [
        punto(-34.6, -58.4, 'pharmacy', 'pharmacy', '  Farmacia \u0000  del\nPueblo '),
        punto(-34.6001, -58.4, 'pharmacy', 'pharmacy', '\u0007 '),
        punto(-34.6002, -58.4, 'pharmacy', 'pharmacy', 'x'.repeat(500)),
      ],
      centro,
      500,
    );
    expect(a!.nombre).toBe('Farmacia del Pueblo');
    expect(b!.nombre).toBeNull();
    expect(c!.nombre).toHaveLength(120);
  });

  it('dos comercios distintos en el mismo punto no se confunden; el mismo repetido sí se junta', () => {
    const ls = extraerLugares(
      [
        punto(-34.6, -58.4, 'pharmacy', 'pharmacy', 'A'),
        punto(-34.6, -58.4, 'pharmacy', 'pharmacy', 'A'),
        punto(-34.6, -58.4, 'pharmacy', 'pharmacy', 'B'),
        punto(-34.6, -58.4, 'bakery', 'bakery', 'A'),
      ],
      centro,
      500,
    );
    expect(ls).toHaveLength(3);
  });

  it('la estación de subte que ya trae la API no se repite, pero otra estación sí aparece', () => {
    const api = { punto: { lat: -34.6, lon: -58.4 } };
    const lejos = -34.6 - (DISTANCIA_MISMA_ESTACION_M + 60) / 111_000;
    const ls = extraerLugares(
      [punto(-34.6005, -58.4, 'railway', 'subway', 'Misma'), punto(lejos, -58.4, 'railway', 'subway', 'Otra')],
      centro,
      1_000,
      api,
    );
    expect(ls.map((l) => l.nombre)).toEqual(['Otra']);
  });
});
