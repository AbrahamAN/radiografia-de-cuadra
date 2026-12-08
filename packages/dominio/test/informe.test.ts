import { describe, expect, it } from 'vitest';
import {
  ErrorDominio,
  generarInforme,
  limiteRectangular,
  prepararDelitos,
  prepararRuido,
  RECTANGULO_CABA,
  textosDelInforme,
  type DatosCiudad,
  type Informe,
  type SectorAnegamiento,
} from '../src';

const COMERCIAL = 'Ruidos molestos provenientes de fuentes fijas de establecimientos que ejerzan actividades económicas.';
const centro = { lat: -34.6, lon: -58.4 };
const cerca = { lat: -34.6005, lon: -58.4 };

const sectores: SectorAnegamiento[] = [
  {
    clasif: 'Sector Crítico',
    poligonos: [
      [
        [
          [-58.401, -34.601],
          [-58.399, -34.601],
          [-58.399, -34.599],
          [-58.401, -34.599],
          [-58.401, -34.601],
        ],
      ],
    ],
  },
];

function datos(parcial: Partial<DatosCiudad> = {}): DatosCiudad {
  return {
    delitos: prepararDelitos([
      { tipo: 'Robo', lat: cerca.lat, lon: cerca.lon },
      { tipo: 'Hurto', lat: cerca.lat, lon: cerca.lon },
      { tipo: 'Lesiones', lat: 0, lon: 0 },
    ]),
    ruido: prepararRuido([{ prestacion: COMERCIAL, fechaIngreso: '2025-05-05', punto: cerca }]),
    sectores,
    estaciones: [{ nombre: 'Lima', linea: 'A', punto: { lat: -34.6092, lon: -58.3806 } }],
    limite: limiteRectangular(),
    grilla: { radioMetros: 300, delitos: [0, 1, 2, 3, 5, 8], ruido: [0, 0, 0, 1, 1, 2] },
    ...parcial,
  };
}

const entrada = (extra: Partial<Parameters<typeof generarInforme>[0]> = {}) => ({
  direccion: 'Av. Corrientes 1234, CABA',
  centro,
  datos: datos(),
  ...extra,
});

const PROHIBIDAS: [string, RegExp][] = [
  ['tendencia', /tendencia/i],
  ['aumentó', /aument[óo]/i],
  ['bajó', /baj[óo]\b/i],
  ['peligrosa', /peligros/i],
  ['segura', /\bseguras?\b/i],
  ['tranquila', /tranquil/i],
  ['riesgo de inundación', /riesgo de inundaci/i],
  ['"alto" aislado', /\balto\b/i],
];

function escenarios(): Informe[] {
  return [
    generarInforme(entrada()),
    generarInforme(entrada({ centro: { lat: -34.62, lon: -58.43 } })), // 0 hechos, afuera del sector
    generarInforme(entrada({ radioMetros: 150 })), // grilla de otro radio
    generarInforme(entrada({ centro: { lat: RECTANGULO_CABA.latMax - 0.0005, lon: -58.4 } })), // radio cortado
  ];
}

describe('generarInforme', () => {
  it('arma los cuatro indicadores con su fuente, fecha y atribución', () => {
    const i = generarInforme(entrada());
    expect(i.radioMetros).toBe(300);
    expect(i.indicadores.delitos.conteo.total).toBe(2);
    expect(i.indicadores.delitos.universo).toEqual({ filas: 3, descartadas: 1, validas: 2 });
    expect(i.indicadores.ruido.conteo.total).toBe(1);
    expect(i.indicadores.inundaciones.resultado.dentroDeSector).toBe(true);
    expect(i.indicadores.subte.estaciones[0]?.nombre).toBe('Lima');
    expect(i.indicadores.inundaciones.fuente.fechaDato).toBe('2019-07-15');
    expect(i.indicadores.delitos.advertencias).toEqual(
      expect.arrayContaining(['UBICACION_APROXIMADA', 'DATOS_2025_EN_REVISION', 'SIN_COMPARACION_ANUAL']),
    );
    expect(i.indicadores.inundaciones.advertencias).toContain('DATO_2019');
    expect(i.atribucion).toContain('BA Data');
  });

  it('compara con la ciudad solo si la grilla tiene el mismo radio', () => {
    expect(generarInforme(entrada()).indicadores.delitos.comparacion?.puntosGrilla).toBe(6);
    expect(generarInforme(entrada({ radioMetros: 150 })).indicadores.delitos.comparacion).toBeNull();
  });

  it.each([100, 149, 175, 301, 501, 1000, Number.NaN])('rechaza el radio %s', (radio) => {
    expect(() => generarInforme(entrada({ radioMetros: radio }))).toThrow(ErrorDominio);
  });

  it.each([150, 200, 300, 450, 500])('acepta el radio %s', (radio) => {
    expect(() => generarInforme(entrada({ radioMetros: radio }))).not.toThrow();
  });

  it('un círculo cortado por el límite agrega la advertencia y el texto', () => {
    const i = generarInforme(entrada({ centro: { lat: RECTANGULO_CABA.latMax - 0.0005, lon: -58.4 } }));
    expect(i.advertencias).toContain('RADIO_CORTADO_POR_LIMITE');
    expect(textosDelInforme(i).join(' ')).toContain('Parte del radio queda fuera de la Ciudad');
  });

  it('un círculo completo no agrega la advertencia', () => {
    expect(generarInforme(entrada()).advertencias).toEqual([]);
  });

  it('con conteo 0 no hay banda y se dice cuánta ciudad también tiene 0', () => {
    const i = generarInforme(entrada({ centro: { lat: -34.62, lon: -58.43 } }));
    expect(i.indicadores.delitos.conteo.total).toBe(0);
    expect(i.indicadores.delitos.comparacion?.banda).toBeNull();
    expect(i.indicadores.delitos.texto.join(' ')).toMatch(/también tiene 0 en este radio/);
  });

  it('fuera de un sector no dice "sin riesgo" y lo expresa como relevamiento 2019', () => {
    const i = generarInforme(entrada({ centro: { lat: -34.62, lon: -58.43 } }));
    const texto = i.indicadores.inundaciones.texto.join(' ');
    expect(texto).toContain('no figura en el relevamiento de 2019');
    expect(texto).not.toMatch(/sin riesgo/i);
  });
});

describe('frases del informe', () => {
  it.each(PROHIBIDAS)('ninguna contiene %s', (_nombre, regex) => {
    for (const informe of escenarios()) {
      for (const frase of textosDelInforme(informe)) {
        expect(frase).not.toMatch(regex);
      }
    }
  });

  it('el texto de ruido aclara que refleja reclamos y no ruido real', () => {
    for (const informe of escenarios()) {
      expect(informe.indicadores.ruido.texto.join(' ')).toContain('Refleja cuánto se reclama, no cuánto ruido hay');
    }
  });

  it('el texto de delitos aclara ubicación aproximada y datos preliminares', () => {
    for (const informe of escenarios()) {
      const texto = informe.indicadores.delitos.texto.join(' ');
      expect(texto).toContain('ubicación aproximada');
      expect(texto).toContain('preliminares');
    }
  });
});
