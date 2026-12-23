import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const html = readFileSync(resolve(RAIZ, 'index.html'), 'utf8');
const meta = (clave: string): string | undefined =>
  new RegExp(`<meta (?:property|name)="${clave}" content="([^"]*)"`).exec(html)?.[1];

describe('vista previa al compartir el enlace', () => {
  it('tiene las etiquetas Open Graph y de tarjeta grande, con título y descripción', () => {
    expect(meta('og:title')).toBe('Radiografía de la cuadra');
    expect(meta('og:type')).toBe('website');
    expect(meta('og:locale')).toBe('es_AR');
    expect(meta('og:description')).toBe(meta('description'));
    expect(meta('og:description')!.length).toBeGreaterThan(60);
    expect(meta('twitter:card')).toBe('summary_large_image');
  });

  it('la imagen es absoluta (las redes no resuelven rutas relativas), mide 1200 x 630 y existe en public/', () => {
    const imagen = meta('og:image')!;
    expect(imagen).toMatch(/^https:\/\/[^/]+\/vista-previa\.png$/);
    expect(meta('og:image:width')).toBe('1200');
    expect(meta('og:image:height')).toBe('630');
    expect(meta('og:image:alt')!.length).toBeGreaterThan(20);
    const archivo = resolve(RAIZ, 'public/vista-previa.png');
    expect(existsSync(archivo)).toBe(true);
    expect(statSync(archivo).size).toBeLessThan(600 * 1024); // algunas redes descartan imágenes pesadas
    const png = readFileSync(archivo);
    expect(png.subarray(1, 4).toString()).toBe('PNG');
    expect(png.readUInt32BE(16)).toBe(1200); // ancho en la cabecera IHDR
    expect(png.readUInt32BE(20)).toBe(630); // alto
  });

  it('la dirección de la imagen y la de la página son del mismo sitio', () => {
    expect(new URL(meta('og:image')!).origin).toBe(new URL(meta('og:url')!).origin);
  });
});
