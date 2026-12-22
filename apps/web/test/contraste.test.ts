import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { CATEGORIA_TOKENS, FONDO_DEL_MAPA, MINIMO, PARES, TOKENS, type NombreDeToken } from '../src/estilos/tokens';
import { CATEGORIAS } from '../src/lib/categorias';
import { hexARgb, relacionDeContraste } from '../src/lib/contraste';

const css = readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), '../src/estilos/tokens.css'), 'utf8');

/** Valores de un bloque de variables del CSS: `--papel: #faf7f2;`. */
function variablesDe(selector: string): Record<string, string> {
  const inicio = css.indexOf(selector);
  expect(inicio, `no se encontró el bloque ${selector}`).toBeGreaterThan(-1);
  const bloque = css.slice(css.indexOf('{', inicio) + 1, css.indexOf('}', inicio));
  return Object.fromEntries([...bloque.matchAll(/--([a-z-]+):\s*(#[0-9a-f]{6});/gi)].map((m) => [m[1]!, m[2]!.toLowerCase()]));
}

describe('relacionDeContraste', () => {
  it('negro sobre blanco es 21:1 y un color sobre sí mismo es 1:1', () => {
    expect(relacionDeContraste('#000000', '#ffffff')).toBeCloseTo(21, 5);
    expect(relacionDeContraste('#777777', '#777777')).toBe(1);
  });

  it('es simétrica', () => {
    expect(relacionDeContraste('#1d5a6b', '#faf7f2')).toBeCloseTo(relacionDeContraste('#faf7f2', '#1d5a6b'), 10);
  });

  it('rechaza colores inválidos', () => {
    expect(() => hexARgb('azul')).toThrow(/inválido/);
  });
});

describe.each(['claro', 'oscuro'] as const)('tokens del tema %s', (tema) => {
  it.each(PARES.map((p) => [`${p.primero} sobre ${p.sobre} (${p.uso})`, p] as const))('%s cumple el mínimo de su tipo', (_nombre, p) => {
    const relacion = relacionDeContraste(TOKENS[tema][p.primero], TOKENS[tema][p.sobre]);
    expect(relacion, `${relacion.toFixed(2)}:1`).toBeGreaterThanOrEqual(MINIMO[p.tipo]);
  });

  it('el borde decorativo NO alcanza 3:1: por eso ningún control puede usarlo', () => {
    expect(relacionDeContraste(TOKENS[tema].borde, TOKENS[tema].superficie)).toBeLessThan(3);
  });

  it('los tres pasos de la barra de comparación se distinguen entre sí (al menos 1,5:1 entre vecinos)', () => {
    const t = TOKENS[tema];
    expect(relacionDeContraste(t.acento, t['acento-medio'])).toBeGreaterThanOrEqual(1.5);
    expect(relacionDeContraste(t['acento-medio'], t['acento-suave'])).toBeGreaterThanOrEqual(1.5);
  });

  it('el paso medio queda entre los otros dos en claridad (un solo tono, de más a menos)', () => {
    const t = TOKENS[tema];
    const brillo = (c: string): number => hexARgb(c).reduce((a, b) => a + b, 0);
    const [a, m, s] = [brillo(t.acento), brillo(t['acento-medio']), brillo(t['acento-suave'])];
    expect(m > Math.min(a, s) && m < Math.max(a, s)).toBe(true);
  });
});

describe('tokens.ts y tokens.css dicen lo mismo', () => {
  const claros = variablesDe(":root,\n[data-tema='claro']");
  const oscuros = variablesDe("[data-tema='oscuro'] {\n  color-scheme: dark");
  const delSistema = variablesDe(':root:not([data-tema])');

  it.each(Object.keys(TOKENS.claro) as NombreDeToken[])('%s coincide en claro y en oscuro', (nombre) => {
    expect(claros[nombre], `claro ${nombre}`).toBe(TOKENS.claro[nombre]);
    expect(oscuros[nombre], `oscuro ${nombre}`).toBe(TOKENS.oscuro[nombre]);
  });

  it('el modo oscuro automático (prefers-color-scheme) usa los mismos valores que el oscuro elegido', () => {
    expect(delSistema).toEqual(oscuros);
  });

  it('no hay tokens de color de alarma: ningún token es rojo ni verde dominante', () => {
    for (const tema of ['claro', 'oscuro'] as const) {
      for (const [nombre, hex] of Object.entries(TOKENS[tema])) {
        const [r, g, b] = hexARgb(hex);
        const dominante = r > g + 40 && r > b + 40 ? 'rojo' : g > r + 40 && g > b + 40 ? 'verde' : null;
        expect(dominante, `${tema}.${nombre} ${hex}`).toBeNull();
      }
    }
  });
});

describe.each(['claro', 'oscuro'] as const)('colores de las categorías del mapa, tema %s', (tema) => {
  const { 'sobre-cat': sobre, ...colores } = CATEGORIA_TOKENS[tema];

  it.each(Object.entries(colores))('%s: el pictograma se lee sobre el pin (3:1) y el pin se ve sobre el mapa (3:1)', (nombre, hex) => {
    const pictograma = relacionDeContraste(sobre, hex);
    const contraElMapa = relacionDeContraste(hex, FONDO_DEL_MAPA[tema]);
    expect(pictograma, `${nombre} pictograma ${pictograma.toFixed(2)}:1`).toBeGreaterThanOrEqual(3);
    expect(contraElMapa, `${nombre} sobre el mapa ${contraElMapa.toFixed(2)}:1`).toBeGreaterThanOrEqual(3);
  });

  it('coinciden con tokens.css, y cada categoría de la web tiene su color', () => {
    const bloque = tema === 'claro' ? variablesDe(":root,\n[data-tema='claro']") : variablesDe("[data-tema='oscuro'] {\n  color-scheme: dark");
    for (const [nombre, hex] of Object.entries(colores)) expect(bloque[`cat-${nombre}`], nombre).toBe(hex);
    expect(bloque['sobre-cat']).toBe(sobre);
    for (const c of CATEGORIAS) expect(colores[c.variable.replace('--cat-', '')], c.id).toBeDefined();
  });
});

describe('categorías del mapa: ningún color solo alcanza', () => {
  it('los trece colores de cada tema son distintos entre sí', () => {
    for (const tema of ['claro', 'oscuro'] as const) {
      const { 'sobre-cat': _s, ...colores } = CATEGORIA_TOKENS[tema];
      expect(new Set(Object.values(colores)).size).toBe(Object.keys(colores).length);
    }
  });
});
