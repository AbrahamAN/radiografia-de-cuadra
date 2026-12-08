import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';

const DIST = resolve(dirname(fileURLToPath(import.meta.url)), '../dist');
const hayBuild = existsSync(resolve(DIST, 'index.html'));

/**
 * Comprueba el build de producción (`npm run build`): se saltea si no existe.
 * Meta de la spec (docs/web.md): JS inicial de la portada por debajo de 110 kB comprimido, sin proj4,
 * y el mapa en un chunk aparte que la portada no descarga.
 */
describe.skipIf(!hayBuild)('bundle de producción', () => {
  const html = hayBuild ? readFileSync(resolve(DIST, 'index.html'), 'utf8') : '';
  const referenciados = [...html.matchAll(/(?:src|href)="\/(assets\/[^"]+\.js)"/g)].map((m) => m[1]!);
  const gzip = (archivo: string): number => gzipSync(readFileSync(resolve(DIST, archivo))).length;
  const todosLosJs = hayBuild ? readdirSync(resolve(DIST, 'assets')).filter((f) => f.endsWith('.js')) : [];

  it('la portada descarga menos de 110 kB de JS comprimido', () => {
    expect(referenciados.length).toBeGreaterThan(0);
    const total = referenciados.reduce((suma, a) => suma + gzip(a), 0);
    expect(total / 1024, `${(total / 1024).toFixed(1)} kB`).toBeLessThan(110);
  });

  it('el mapa va en un chunk aparte y la portada no lo referencia', () => {
    const mapa = todosLosJs.find((f) => /^Mapa-/.test(f));
    expect(mapa).toBeDefined();
    expect(referenciados.some((r) => r.includes('Mapa-'))).toBe(false);
    expect(html).not.toMatch(/maplibre/i);
  });

  it('proj4 y el código de servidor del dominio no entraron a ningún chunk', () => {
    for (const archivo of todosLosJs) {
      const texto = readFileSync(resolve(DIST, 'assets', archivo), 'utf8');
      expect(texto, archivo).not.toMatch(/proj4|tmerc|\+proj=/i);
    }
  });

  it('el worker de MapLibre está en el build (sin él el mapa no dibuja)', () => {
    expect(readdirSync(resolve(DIST, 'assets')).some((f) => /maplibre-gl-worker/.test(f))).toBe(true);
  });
});
