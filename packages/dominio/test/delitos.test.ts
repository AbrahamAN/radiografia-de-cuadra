import { describe, expect, it } from 'vitest';
import { contarDelitos, porcentajeEnPuntosRepetidos, prepararDelitos, type Delito } from '../src';

const centro = { lat: -34.6, lon: -58.4 };
const cerca = { lat: -34.6005, lon: -58.4 }; // ~55 m
const lejos = { lat: -34.62, lon: -58.4 }; // ~2,2 km

const delito = (tipo: Delito['tipo'], lat: number | null, lon: number | null): Delito => ({ tipo, lat, lon });

describe('prepararDelitos', () => {
  const filas: Delito[] = [
    delito('Robo', cerca.lat, cerca.lon),
    delito('Hurto', cerca.lat, cerca.lon),
    delito('Lesiones', 0, 0),
    delito('Robo', null, null),
    delito('Homicidios', -34.9, -58.4), // fuera del límite
    delito('Amenazas', cerca.lat, cerca.lon),
    delito('Vialidad', 0, 0),
  ];

  it('con los 4 tipos por defecto descarta 0,0, NULL y fuera del límite', () => {
    const u = prepararDelitos(filas);
    expect(u.filas).toBe(5);
    expect(u.descartadas).toBe(3);
    expect(u.validos).toHaveLength(2);
  });

  it('con incluirTipos suma Amenazas y Vialidad al universo', () => {
    const u = prepararDelitos(filas, ['Homicidios', 'Robo', 'Hurto', 'Lesiones', 'Amenazas', 'Vialidad']);
    expect(u.filas).toBe(7);
    expect(u.descartadas).toBe(4);
    expect(u.validos).toHaveLength(3);
  });
});

describe('contarDelitos', () => {
  const { validos } = prepararDelitos([
    delito('Robo', cerca.lat, cerca.lon),
    delito('Robo', cerca.lat, cerca.lon),
    delito('Hurto', cerca.lat, cerca.lon),
    delito('Robo', lejos.lat, lejos.lon),
  ]);

  it('cuenta por tipo solo lo que cae dentro del radio', () => {
    const c = contarDelitos(validos, centro, 300);
    expect(c.total).toBe(3);
    expect(c.porTipo).toEqual({ Robo: 2, Hurto: 1 });
  });

  it('un radio chico deja afuera lo lejano y uno enorme lo incluye', () => {
    expect(contarDelitos(validos, centro, 10).total).toBe(0);
    expect(contarDelitos(validos, centro, 5000).total).toBe(4);
  });
});

describe('porcentajeEnPuntosRepetidos', () => {
  it('cuenta las filas que comparten punto exacto con otra', () => {
    const { validos } = prepararDelitos([
      delito('Robo', -34.6, -58.4),
      delito('Robo', -34.6, -58.4),
      delito('Hurto', -34.61, -58.41),
      delito('Hurto', -34.62, -58.42),
    ]);
    expect(porcentajeEnPuntosRepetidos(validos)).toBe(50);
  });

  it('sin hechos da 0', () => {
    expect(porcentajeEnPuntosRepetidos([])).toBe(0);
  });
});
