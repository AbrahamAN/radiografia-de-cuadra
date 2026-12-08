import { describe, expect, it } from 'vitest';
import {
  circuloCompleto,
  dentroDelRadio,
  distanciaAPoligonoMetros,
  distanciaMetros,
  limiteRectangular,
  puntoEnPoligono,
  RECTANGULO_CABA,
  type Poligono,
} from '../src';

const cuadrado: Poligono = [
  [
    [-58.401, -34.601],
    [-58.399, -34.601],
    [-58.399, -34.599],
    [-58.401, -34.599],
    [-58.401, -34.601],
  ],
];

describe('distanciaMetros', () => {
  it('un grado de latitud mide unos 111.195 m', () => {
    expect(distanciaMetros({ lat: 0, lon: 0 }, { lat: 1, lon: 0 })).toBeCloseTo(111194.93, 0);
  });

  it('es simétrica y cero entre el mismo punto', () => {
    const a = { lat: -34.6037, lon: -58.3816 };
    const b = { lat: -34.5875, lon: -58.4206 };
    expect(distanciaMetros(a, a)).toBe(0);
    expect(distanciaMetros(a, b)).toBeCloseTo(distanciaMetros(b, a), 6);
  });
});

describe('dentroDelRadio', () => {
  const centro = { lat: -34.6, lon: -58.4 };
  const punto = { lat: -34.6, lon: -58.397 };
  const d = distanciaMetros(centro, punto);

  it('un punto exactamente a radioMetros cuenta como dentro', () => {
    expect(dentroDelRadio(centro, punto, d)).toBe(true);
  });

  it('un punto apenas más lejos que el radio queda afuera', () => {
    expect(dentroDelRadio(centro, punto, d - 0.001)).toBe(false);
  });
});

describe('polígonos', () => {
  it('detecta puntos adentro y afuera', () => {
    expect(puntoEnPoligono({ lat: -34.6, lon: -58.4 }, cuadrado)).toBe(true);
    expect(puntoEnPoligono({ lat: -34.6, lon: -58.39 }, cuadrado)).toBe(false);
  });

  it('un hueco no cuenta como adentro', () => {
    const conHueco: Poligono = [
      cuadrado[0]!,
      [
        [-58.4005, -34.6005],
        [-58.3995, -34.6005],
        [-58.3995, -34.5995],
        [-58.4005, -34.5995],
        [-58.4005, -34.6005],
      ],
    ];
    expect(puntoEnPoligono({ lat: -34.6, lon: -58.4 }, conHueco)).toBe(false);
    expect(puntoEnPoligono({ lat: -34.6008, lon: -58.4 }, conHueco)).toBe(true);
  });

  it('la distancia es 0 adentro y positiva afuera', () => {
    expect(distanciaAPoligonoMetros({ lat: -34.6, lon: -58.4 }, cuadrado)).toBe(0);
    // 0,001 grados al norte del borde superior (-34,599): unos 111 m
    expect(distanciaAPoligonoMetros({ lat: -34.598, lon: -58.4 }, cuadrado)).toBeCloseTo(111.2, 0);
  });
});

describe('límite y círculo completo', () => {
  const limite = limiteRectangular();

  it('un punto céntrico tiene el círculo completo', () => {
    expect(circuloCompleto({ lat: -34.6, lon: -58.4 }, 500, limite)).toBe(true);
  });

  it('un punto cerca del borde no', () => {
    const cercaDelBorde = { lat: RECTANGULO_CABA.latMax - 0.0005, lon: -58.4 };
    expect(circuloCompleto(cercaDelBorde, 300, limite)).toBe(false);
  });

  it('un punto fuera del límite no', () => {
    expect(circuloCompleto({ lat: -34.8, lon: -58.4 }, 150, limite)).toBe(false);
  });
});
