import { createReadStream } from 'node:fs';

/**
 * Lee un CSV con comillas y saltos de línea dentro de campos, fila por fila, sin cargarlo entero en memoria.
 * Los archivos de BA Data traen el encoding roto en origen: se leen como UTF-8 y los caracteres de reemplazo
 * se toleran más adelante (el normalizador del dominio los ignora).
 */
export async function* filasCsv(ruta: string): AsyncGenerator<Record<string, string>> {
  let cabecera: string[] | null = null;
  let campo = '';
  let fila: string[] = [];
  let entreComillas = false;
  let comillaPendiente = false;

  const cerrarFila = function* (): Generator<Record<string, string>> {
    fila.push(campo);
    campo = '';
    if (!cabecera) {
      cabecera = fila.map((c) => c.replace(/^﻿/, '').trim());
    } else if (fila.length > 1 || fila[0] !== '') {
      const registro: Record<string, string> = {};
      cabecera.forEach((nombre, i) => (registro[nombre] = fila[i] ?? ''));
      yield registro;
    }
    fila = [];
  };

  for await (const trozo of createReadStream(ruta, { encoding: 'utf8' })) {
    for (const c of trozo as string) {
      if (comillaPendiente) {
        comillaPendiente = false;
        if (c === '"') {
          campo += '"';
          continue;
        }
        entreComillas = false;
      }
      if (entreComillas) {
        if (c === '"') comillaPendiente = true;
        else campo += c;
      } else if (c === '"' && campo === '') entreComillas = true; // una comilla en medio de un campo sin comillas es texto
      else if (c === ',') {
        fila.push(campo);
        campo = '';
      } else if (c === '\n') yield* cerrarFila();
      else if (c !== '\r') campo += c;
    }
  }
  if (campo !== '' || fila.length > 0) yield* cerrarFila();
}

/** Número de un campo de CSV, o null si está vacío, es NULL/NA o no es un número. */
export function numeroODefecto(texto: string | undefined): number | null {
  if (texto === undefined) return null;
  const t = texto.trim();
  // Solo decimales con punto: Number() aceptaría '', ' ', '0x10' o 'Infinity'.
  if (!/^-?\d+(\.\d+)?([eE][+-]?\d+)?$/.test(t)) return null;
  return Number(t);
}
