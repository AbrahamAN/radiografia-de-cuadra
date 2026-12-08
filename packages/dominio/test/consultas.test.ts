import { describe, expect, it } from 'vitest';
import {
  circuloCompleto,
  ErrorDominio,
  CODIGOS_ADVERTENCIA,
  CODIGOS_ERROR,
  consultasEnMemoria,
  dentroDelLimiteConTolerancia,
  distanciaMetros,
  generarInforme,
  informeDesdeConsultas,
  interpretarRespuestaUsig,
  limiteDesdePoligonos,
  limiteRectangular,
  prepararDelitos,
  prepararRuido,
  sinAnillosInteriores,
  type DatosCiudad,
  type Limite,
  type Poligono,
} from '../src';

const AHORA = new Date('2026-12-08T12:00:00.000Z');
const centro = { lat: -34.6, lon: -58.4 };
const cerca = { lat: -34.6005, lon: -58.4 };

function datos(): DatosCiudad {
  return {
    delitos: prepararDelitos([
      { tipo: 'Robo', lat: cerca.lat, lon: cerca.lon },
      { tipo: 'Hurto', lat: -34.601, lon: -58.401 },
      { tipo: 'Lesiones', lat: 0, lon: 0 },
    ]),
    ruido: prepararRuido([
      {
        prestacion: 'Ruidos molestos provenientes de fuentes fijas de establecimientos que ejerzan actividades económicas.',
        fechaIngreso: '2025-05-05',
        punto: cerca,
      },
    ]),
    sectores: [],
    estaciones: [{ nombre: 'Lima', linea: 'A', punto: { lat: -34.6092, lon: -58.3806 } }],
    limite: limiteRectangular(),
    grilla: { radioMetros: 300, delitos: [0, 1, 2, 3], ruido: [0, 0, 1, 2] },
  };
}

describe('informeDesdeConsultas', () => {
  it('con el adaptador de memoria da el mismo informe que generarInforme', async () => {
    const d = datos();
    const esperado = generarInforme({ direccion: 'X', centro, datos: d, ahora: AHORA });
    const real = await informeDesdeConsultas(consultasEnMemoria(d), { direccion: 'X', centro, ahora: AHORA });
    expect(real).toEqual(esperado);
  });

  it('también cuando la grilla es de otro radio', async () => {
    const d = datos();
    const esperado = generarInforme({ direccion: 'X', centro, radioMetros: 200, datos: d, ahora: AHORA });
    const real = await informeDesdeConsultas(consultasEnMemoria(d), {
      direccion: 'X',
      centro,
      radioMetros: 200,
      ahora: AHORA,
    });
    expect(real).toEqual(esperado);
    expect(real.indicadores.delitos.comparacion).toBeNull();
  });

  it('valida el radio igual que generarInforme', async () => {
    await expect(informeDesdeConsultas(consultasEnMemoria(datos()), { direccion: 'X', centro, radioMetros: 175 })).rejects.toMatchObject({
      codigo: 'RADIO_INVALIDO',
    });
  });

  it('el informe trae la fecha de generación en ISO 8601', async () => {
    const i = await informeDesdeConsultas(consultasEnMemoria(datos()), { direccion: 'X', centro, ahora: AHORA });
    expect(i.generadoEn).toBe('2026-12-08T12:00:00.000Z');
  });
});

describe('límite: tolerancia y círculo completo', () => {
  const limite = limiteRectangular();

  it('un punto a 30 m afuera del borde se acepta con la tolerancia de 50 m', () => {
    const afuera = { lat: -34.5265 + 0.00027, lon: -58.4 }; // ~30 m al norte del borde
    expect(limite.contiene(afuera)).toBe(false);
    expect(dentroDelLimiteConTolerancia(afuera, limite)).toBe(true);
  });

  it('un punto a unos 110 m afuera se descarta', () => {
    expect(dentroDelLimiteConTolerancia({ lat: -34.5265 + 0.001, lon: -58.4 }, limite)).toBe(false);
  });

  it('la tolerancia no vale para el círculo completo', () => {
    const afuera = { lat: -34.5265 + 0.00027, lon: -58.4 };
    expect(circuloCompleto(afuera, 150, limite)).toBe(false);
  });

  it('el círculo es completo solo si la distancia al borde es estrictamente mayor que el radio', () => {
    const p = { lat: -34.6, lon: -58.4 };
    const d = limite.distanciaAlBordeMetros(p);
    const fijo: Limite = { contiene: () => true, distanciaAlBordeMetros: () => d };
    expect(circuloCompleto(p, d - 0.001, fijo)).toBe(true);
    expect(circuloCompleto(p, d, fijo)).toBe(false);
  });

  it('el descarte de delitos y ruido usa la tolerancia', () => {
    const afuera = { lat: -34.5265 + 0.00027, lon: -58.4 };
    const lejos = { lat: -34.5265 + 0.001, lon: -58.4 };
    const u = prepararDelitos([
      { tipo: 'Robo', lat: afuera.lat, lon: afuera.lon },
      { tipo: 'Robo', lat: lejos.lat, lon: lejos.lon },
    ]);
    expect(u.validos).toHaveLength(1);
    expect(u.descartadas).toBe(1);
  });
});

describe('sinAnillosInteriores', () => {
  const exterior = [
    [-58.41, -34.61],
    [-58.39, -34.61],
    [-58.39, -34.59],
    [-58.41, -34.59],
    [-58.41, -34.61],
  ] as const;
  const astilla = [
    [-58.4001, -34.6001],
    [-58.3999, -34.6001],
    [-58.3999, -34.5999],
    [-58.4001, -34.5999],
    [-58.4001, -34.6001],
  ] as const;
  const conAstilla: Poligono = [exterior, astilla];

  it('quita los huecos', () => {
    expect(sinAnillosInteriores([conAstilla])).toEqual([[exterior]]);
  });

  it('sin quitarlos, la astilla cuenta como borde y cierra la distancia al borde', () => {
    const con = limiteDesdePoligonos([conAstilla]);
    const sin = limiteDesdePoligonos(sinAnillosInteriores([conAstilla]));
    const p = { lat: -34.6005, lon: -58.4 };
    expect(con.distanciaAlBordeMetros(p)).toBeLessThan(60);
    expect(sin.distanciaAlBordeMetros(p)).toBeGreaterThan(900);
    expect(distanciaMetros(p, { lat: -34.6001, lon: -58.4 })).toBeGreaterThan(0);
  });
});

describe('catálogos', () => {
  it('los códigos de error y de advertencia no tienen duplicados', () => {
    expect(new Set(CODIGOS_ERROR).size).toBe(CODIGOS_ERROR.length);
    expect(new Set(CODIGOS_ADVERTENCIA).size).toBe(CODIGOS_ADVERTENCIA.length);
  });
});

describe('interpretarRespuestaUsig: datos inválidos', () => {
  const caba = (coordenadas: unknown) => ({
    direccionesNormalizadas: [{ direccion: 'X 1, CABA', cod_partido: 'caba', coordenadas }],
  });

  it.each([
    ['vacías', { x: '', y: '' }],
    ['nulas', { x: null, y: null }],
    ['ausentes', undefined],
    ['con texto', { x: 'abc', y: '-34.6' }],
    ['infinitas', { x: Number.POSITIVE_INFINITY, y: -34.6 }],
    ['fuera del mapa', { x: 10, y: 200 }],
    ['en 0,0', { x: 0, y: 0 }],
    ['de otra ciudad', { x: -43.25, y: -22.9 }],
  ])('coordenadas %s no dan un punto', (_nombre, coordenadas) => {
    expect(() => interpretarRespuestaUsig(caba(coordenadas))).toThrowError(/coordenadas válidas/);
  });

  it('una lista que no es lista no rompe con TypeError', () => {
    expect(() => interpretarRespuestaUsig({ direccionesNormalizadas: 'texto' })).toThrow(ErrorDominio);
    expect(() => interpretarRespuestaUsig({ direccionesNormalizadas: [null, 3] })).toThrow(ErrorDominio);
  });

  it('el errorMessage se limpia: sin caracteres de control y acotado', () => {
    const largo = 'x'.repeat(500);
    try {
      interpretarRespuestaUsig({ direccionesNormalizadas: [], errorMessage: `Hola\u0000\u0007\nmundo ${largo}` });
      throw new Error('no debería llegar');
    } catch (e) {
      const m = (e as ErrorDominio).message;
      expect(m).not.toMatch(/[\u0000-\u001f]/);
      expect(m.length).toBeLessThanOrEqual(200);
      expect(m.startsWith('Hola mundo')).toBe(true);
    }
  });

  it('un errorMessage que no es texto cae en el mensaje por defecto', () => {
    expect(() => interpretarRespuestaUsig({ direccionesNormalizadas: [], errorMessage: { a: 1 } })).toThrowError('No se encontró la dirección.');
  });

  it('coordenadas válidas con signo y como texto siguen funcionando', () => {
    expect(interpretarRespuestaUsig(caba({ x: '-58.384750', y: '-34.595701' })).punto).toEqual({ lat: -34.595701, lon: -58.38475 });
  });
});

describe('ventana de ruido con hora', () => {
  it('el último día cuenta aunque la fecha traiga la hora', () => {
    const comercial = 'Ruidos molestos provenientes de fuentes fijas de establecimientos que ejerzan actividades económicas.';
    const u = prepararRuido([
      { prestacion: comercial, fechaIngreso: '2025-12-31 10:00:00 AM', punto: { lat: -34.6, lon: -58.4 } },
      { prestacion: comercial, fechaIngreso: '2026-01-01 00:00:01', punto: { lat: -34.6, lon: -58.4 } },
    ]);
    expect(u.filas).toBe(1);
  });
});
