import { createReadStream, existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  porcentajeEnPuntosRepetidos,
  prepararDelitos,
  prepararRuido,
  reclamoDesdePlano,
  TIPOS_DELITO,
  type Delito,
  type Reclamo,
  type TipoDelito,
} from '../src';

/**
 * Control de aceptación contra los CSV reales de 2025 (ver docs/fuentes.md y docs/dominio.md).
 * Solo corre si DATOS_DIR apunta a una carpeta con delitos_2025.csv y sistema-unico-de-atencion-ciudadana-2025.csv.
 */
const DIR = process.env.DATOS_DIR;
const ARCHIVO_DELITOS = DIR ? join(DIR, 'delitos_2025.csv') : '';
const ARCHIVO_SUACI = DIR ? join(DIR, 'sistema-unico-de-atencion-ciudadana-2025.csv') : '';
const hayDatos = Boolean(DIR) && existsSync(ARCHIVO_DELITOS) && existsSync(ARCHIVO_SUACI);

/** Lee un CSV con comillas y saltos de línea dentro de campos, fila por fila. */
async function* filasCsv(ruta: string): AsyncGenerator<Record<string, string>> {
  let cabecera: string[] | null = null;
  let campo = '';
  let fila: string[] = [];
  let entreComillas = false;
  let comillaPendiente = false;

  const cerrarFila = function* (): Generator<Record<string, string>> {
    fila.push(campo);
    campo = '';
    if (!cabecera) cabecera = fila;
    else if (fila.length > 1 || fila[0] !== '') {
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
      } else if (c === '"') entreComillas = true;
      else if (c === ',') {
        fila.push(campo);
        campo = '';
      } else if (c === '\n') yield* cerrarFila();
      else if (c !== '\r') campo += c;
    }
  }
  if (campo !== '' || fila.length > 0) yield* cerrarFila();
}

const numero = (texto: string | undefined): number | null => {
  if (texto === undefined || texto === '' || texto === 'NULL' || texto === 'NA') return null;
  const n = Number(texto);
  return Number.isFinite(n) ? n : null;
};

describe.skipIf(!hayDatos)('datos reales 2025', () => {
  it('delitos: totales de la spec para 4 y 6 tipos', async () => {
    const delitos: Delito[] = [];
    for await (const f of filasCsv(ARCHIVO_DELITOS)) {
      delitos.push({ tipo: f['tipo'] as TipoDelito, lat: numero(f['latitud']), lon: numero(f['longitud']) });
    }
    expect(delitos).toHaveLength(133203);

    const cuatro = prepararDelitos(delitos);
    expect(cuatro.filas).toBe(111332);
    expect(cuatro.descartadas).toBe(1675);
    expect(cuatro.validos).toHaveLength(109657);
    expect(porcentajeEnPuntosRepetidos(cuatro.validos)).toBeCloseTo(45.9, 1);

    const seis = prepararDelitos(delitos, TIPOS_DELITO);
    expect(seis.filas).toBe(133203);
    expect(seis.descartadas).toBe(2782);
    expect(seis.validos).toHaveLength(130421);
    expect(porcentajeEnPuntosRepetidos(seis.validos)).toBeCloseTo(45.5, 1);
  }, 120_000);

  it('ruido: 3.915 antes de descartar y 3.900 con ubicación', async () => {
    const reclamos: Reclamo[] = [];
    for await (const f of filasCsv(ARCHIVO_SUACI)) {
      // En 2025 las columnas `long` y `lat` traen x,y planos (no grados).
      reclamos.push(reclamoDesdePlano(f['prestacion'] ?? '', f['fecha_ingreso'] ?? '', numero(f['long']), numero(f['lat'])));
    }
    const u = prepararRuido(reclamos);
    expect(u.filas).toBe(3915);
    expect(u.sinUbicacion).toBe(15);
    expect(u.validos).toHaveLength(3900);
  }, 300_000);
});
