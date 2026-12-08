import { describe, expect, it } from 'vitest';
import { distanciaMetros, generarGrilla, lonLatAPlano, type Poligono } from '../src';

// Cuadrado de ~2 km de lado alrededor de Plaza de Mayo.
const cuadrado: Poligono = [
  [
    [-58.38, -34.61],
    [-58.36, -34.61],
    [-58.36, -34.59],
    [-58.38, -34.59],
    [-58.38, -34.61],
  ],
];

describe('generarGrilla', () => {
  const puntos = generarGrilla([cuadrado]);

  it('todos los puntos están dentro del polígono', () => {
    expect(puntos.length).toBeGreaterThan(0);
    for (const p of puntos) {
      expect(p.lon).toBeGreaterThanOrEqual(-58.38);
      expect(p.lon).toBeLessThanOrEqual(-58.36);
      expect(p.lat).toBeGreaterThanOrEqual(-34.61);
      expect(p.lat).toBeLessThanOrEqual(-34.59);
    }
  });

  it('son múltiplos de 250 m en el plano de CABA', () => {
    for (const p of puntos) {
      const { x, y } = lonLatAPlano(p);
      expect(Math.abs(x / 250 - Math.round(x / 250))).toBeLessThan(1e-6);
      expect(Math.abs(y / 250 - Math.round(y / 250))).toBeLessThan(1e-6);
    }
  });

  it('la cantidad es la esperable para el área (~ 2,0 km x 2,2 km / 250 m)', () => {
    const area = (distanciaMetros({ lat: -34.6, lon: -58.38 }, { lat: -34.6, lon: -58.36 }) / 250) *
      (distanciaMetros({ lat: -34.61, lon: -58.37 }, { lat: -34.59, lon: -58.37 }) / 250);
    expect(puntos.length).toBeGreaterThan(area * 0.9);
    expect(puntos.length).toBeLessThan(area * 1.1);
  });

  it('es determinista', () => {
    expect(generarGrilla([cuadrado])).toEqual(puntos);
  });

  it('un hueco deja sin puntos esa zona', () => {
    const hueco: Poligono = [
      cuadrado[0]!,
      [
        [-58.375, -34.605],
        [-58.365, -34.605],
        [-58.365, -34.595],
        [-58.375, -34.595],
        [-58.375, -34.605],
      ],
    ];
    const conHueco = generarGrilla([hueco]);
    expect(conHueco.length).toBeLessThan(puntos.length);
    expect(conHueco.some((p) => p.lon > -58.375 && p.lon < -58.365 && p.lat > -34.605 && p.lat < -34.595)).toBe(false);
  });

  it('sin polígonos no hay grilla', () => {
    expect(generarGrilla([])).toEqual([]);
  });
});
