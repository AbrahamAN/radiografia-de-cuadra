import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Page, Route } from '@playwright/test';

const AQUI = dirname(fileURLToPath(import.meta.url));
const DOCS = resolve(AQUI, '../../../docs');

interface EjemploDeDocs {
  direccion: string;
}

const lista = JSON.parse(readFileSync(resolve(DOCS, 'ejemplos/direcciones.json'), 'utf8')) as { ejemplos: EjemploDeDocs[] };
export const DIRECCIONES = lista.ejemplos.map((e) => e.direccion);

const ARCHIVO_DE: Record<string, string> = {
  'Av. Corrientes 1234': 'informe-corrientes-1234.json',
  'Honduras 5000': 'informe-honduras-5000.json',
  'Av. Triunvirato 4000': 'informe-av-triunvirato-4000.json',
  'Av. Rivadavia 11000': 'informe-av-rivadavia-11000.json',
  'Av. Don Pedro de Mendoza 1500': 'informe-av-don-pedro-de-mendoza-1500.json',
  'Av. Castañares 4000': 'informe-av-castanares-4000.json',
};

/** Respuesta real de la API (capturada con los datos reales) para una de las seis direcciones. */
export const informeDe = (direccion: string, radio?: number): Record<string, unknown> => {
  const archivo = ARCHIVO_DE[direccion];
  if (!archivo) throw new Error(`No hay informe real de ejemplo para ${direccion}`);
  const informe = JSON.parse(readFileSync(resolve(DOCS, 'ejemplos', archivo), 'utf8')) as Record<string, unknown>;
  return radio === undefined ? informe : { ...informe, radioMetros: radio };
};

export type Comportamiento =
  | { tipo: 'informe' }
  | { tipo: 'error'; estado: number; codigo: string; mensaje?: string; cabeceras?: Record<string, string> }
  | { tipo: 'red-caida' }
  | { tipo: 'html'; estado: number }
  | { tipo: 'json-roto' }
  | { tipo: 'lento'; ms: number };

/**
 * Simula la API con las respuestas reales de docs/ejemplos. Devuelve las URLs pedidas, para comprobar
 * qué radio y cuántas veces se pidió.
 */
export async function simularApi(page: Page, comportamiento: (direccion: string, n: number) => Comportamiento = () => ({ tipo: 'informe' })): Promise<string[]> {
  const pedidos: string[] = [];
  await page.route('**/v1/informe**', async (ruta: Route) => {
    const url = new URL(ruta.request().url());
    pedidos.push(url.search);
    const direccion = url.searchParams.get('direccion') ?? '';
    const radio = Number(url.searchParams.get('radio') ?? '300');
    // Un punto del mapa: la API real no geocodifica, el centro es el punto. Se responde con un informe real, con ese centro.
    const lat = url.searchParams.get('lat');
    const lon = url.searchParams.get('lon');
    const informeDelPedido = (): Record<string, unknown> =>
      lat !== null && lon !== null
        ? { ...informeDe(DIRECCIONES[0]!, radio), centro: { lat: Number(lat), lon: Number(lon) }, direccion: `Punto elegido en el mapa (${Number(lat).toFixed(5)}, ${Number(lon).toFixed(5)})` }
        : informeDe(direccion, radio);
    const c = comportamiento(direccion, pedidos.length);
    switch (c.tipo) {
      case 'informe':
        return ruta.fulfill({ json: informeDelPedido() });
      case 'error':
        return ruta.fulfill({ status: c.estado, headers: c.cabeceras ?? {}, json: { codigo: c.codigo, mensaje: c.mensaje ?? 'x' } });
      case 'red-caida':
        return ruta.abort('failed');
      case 'html':
        return ruta.fulfill({ status: c.estado, contentType: 'text/html', body: '<html><body>Bad Gateway</body></html>' });
      case 'json-roto':
        return ruta.fulfill({ status: 200, contentType: 'application/json', body: '{"direccion": ' });
      case 'lento':
        await new Promise((r) => setTimeout(r, c.ms));
        return ruta.fulfill({ json: informeDelPedido() });
    }
  });
  return pedidos;
}

/** Errores de consola y de página. Los warnings (GPU por software, estilos del mapa) no cuentan: son del entorno. */
export function vigilarConsola(page: Page): string[] {
  const errores: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errores.push(`consola: ${m.text()}`);
  });
  page.on('pageerror', (e) => errores.push(`página: ${e.message}`));
  return errores;
}

/**
 * Reemplaza los estilos de OpenFreeMap por uno mínimo y local: el mapa de MapLibre es real (WebGL, clics, arrastres, marcadores,
 * capas) pero no depende de un servicio externo. Devuelve cuántas veces se pidió el estilo, para comprobar que no se recrea.
 */
export async function estiloLocal(page: Page): Promise<{ pedidos: () => number }> {
  let pedidos = 0;
  await page.route('**/tiles.openfreemap.org/styles/**', (ruta) => {
    pedidos++;
    const oscuro = ruta.request().url().endsWith('/dark');
    return ruta.fulfill({
      json: { version: 8, sources: {}, layers: [{ id: 'fondo', type: 'background', paint: { 'background-color': oscuro ? '#1b2a30' : '#e8e4dc' } }] },
    });
  });
  await page.route('**/tiles.openfreemap.org/planet/**', (ruta) => ruta.abort());
  return { pedidos: () => pedidos };
}
