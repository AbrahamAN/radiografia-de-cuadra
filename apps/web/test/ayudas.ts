import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Informe } from '@radiografia/dominio/contrato';
import { screen } from '@testing-library/react';

// Con jsdom, `new URL()` es la de jsdom y fileURLToPath la rechaza: se parte de la ruta de este archivo como texto.
const AQUI = dirname(fileURLToPath(import.meta.url));
const docs = (rel: string): string => resolve(AQUI, '../../../docs', rel);

export const NOMBRES_DE_EJEMPLOS = [
  'informe-corrientes-1234.json',
  'informe-honduras-5000.json',
  'informe-av-triunvirato-4000.json',
  'informe-av-rivadavia-11000.json',
  'informe-av-don-pedro-de-mendoza-1500.json',
  'informe-av-castanares-4000.json',
] as const;

/** Respuesta real de la API para una de las seis direcciones de ejemplo (docs/ejemplos). */
export function informeReal(nombre: (typeof NOMBRES_DE_EJEMPLOS)[number] = 'informe-corrientes-1234.json'): Informe {
  return JSON.parse(readFileSync(docs(`ejemplos/${nombre}`), 'utf8')) as Informe;
}

export const leerArchivo = (rel: string): string => readFileSync(resolve(AQUI, rel), 'utf8');

export const respuestaJson = (cuerpo: unknown, init: ResponseInit = {}): Response =>
  new Response(JSON.stringify(cuerpo), { headers: { 'content-type': 'application/json' }, ...init });

/** Frases que ninguna pantalla puede decir (ver docs/dominio.md y docs/web.md). */
export const PROHIBIDAS: [string, RegExp][] = [
  ['tendencia', /tendencia/i],
  ['aumentó', /aument[óo]/i],
  ['bajó', /\bbaj[óo]\b/i],
  ['peligrosa', /peligros/i],
  ['segura', /\bseguras?\b/i],
  ['tranquila', /tranquil/i],
  ['riesgo de inundación', /riesgo de inundaci/i],
  ['"alto" aislado', /\balto\b/i],
];

/** Las alertas con texto (el campo de dirección tiene la suya, vacía hasta que haya un error de validación). */
export async function alertaConTexto(texto: string | RegExp): Promise<HTMLElement> {
  const elemento = await screen.findByText(texto);
  const alerta = elemento.closest<HTMLElement>('[role="alert"]');
  if (!alerta) throw new Error(`"${String(texto)}" no está dentro de una región role="alert"`);
  return alerta;
}
