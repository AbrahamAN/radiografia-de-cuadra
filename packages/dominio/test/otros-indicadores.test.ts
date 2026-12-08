import { describe, expect, it } from 'vitest';
import {
  compararConCiudad,
  consultaParaUsig,
  ErrorDominio,
  estacionesMasCercanas,
  evaluarInundaciones,
  interpretarRespuestaUsig,
  type Estacion,
  type SectorAnegamiento,
} from '../src';

describe('inundaciones', () => {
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
    {
      clasif: 'Sector a monitorear',
      poligonos: [
        [
          [
            [-58.351, -34.601],
            [-58.349, -34.601],
            [-58.349, -34.599],
            [-58.351, -34.599],
            [-58.351, -34.601],
          ],
        ],
      ],
    },
  ];

  it('adentro de un sector: distancia 0 y su clasificación', () => {
    const r = evaluarInundaciones({ lat: -34.6, lon: -58.4 }, sectores);
    expect(r).toEqual({ dentroDeSector: true, clasif: 'Sector Crítico', distanciaASectorMetros: 0 });
  });

  it('afuera y cerca: distancia al borde del más cercano', () => {
    const r = evaluarInundaciones({ lat: -34.598, lon: -58.4 }, sectores);
    expect(r.dentroDeSector).toBe(false);
    expect(r.clasif).toBe('Sector Crítico');
    expect(r.distanciaASectorMetros).toBeCloseTo(111.2, 0);
  });

  it('afuera y lejos: elige el sector más cercano de todos', () => {
    const r = evaluarInundaciones({ lat: -34.6, lon: -58.36 }, sectores);
    expect(r.clasif).toBe('Sector a monitorear');
    expect(r.distanciaASectorMetros).toBeGreaterThan(800);
  });

  it('sin sectores cargados no inventa una distancia', () => {
    expect(evaluarInundaciones({ lat: -34.6, lon: -58.4 }, [])).toEqual({
      dentroDeSector: false,
      clasif: null,
      distanciaASectorMetros: null,
    });
  });
});

describe('subte', () => {
  const estaciones: Estacion[] = [
    { nombre: 'Retiro', linea: 'C', punto: { lat: -34.5915, lon: -58.3744 } },
    { nombre: 'Retiro', linea: 'E', punto: { lat: -34.5949, lon: -58.3737 } },
    { nombre: 'Lima', linea: 'A', punto: { lat: -34.6092, lon: -58.3806 } },
  ];

  it('devuelve la más cercana con su línea', () => {
    const [e] = estacionesMasCercanas({ lat: -34.5951, lon: -58.3737 }, estaciones);
    expect(e?.nombre).toBe('Retiro');
    expect(e?.linea).toBe('E');
    expect(e!.distanciaMetros).toBeLessThan(50);
  });

  it('estaciones homónimas son puntos distintos y salen ordenadas por distancia', () => {
    const r = estacionesMasCercanas({ lat: -34.5951, lon: -58.3737 }, estaciones, 3);
    expect(r.map((e) => `${e.nombre} ${e.linea}`)).toEqual(['Retiro E', 'Retiro C', 'Lima A']);
  });
});

describe('compararConCiudad', () => {
  const grilla = [0, 0, 0, 1, 2, 2, 3, 5, 8, 13];

  it('percentil estrictamente menor e igual, con mediana y N', () => {
    const c = compararConCiudad(2, grilla)!;
    expect(c.percentilMenor).toBe(40); // 0,0,0,1
    expect(c.percentilIgual).toBe(20); // 2,2
    expect(c.medianaCiudad).toBe(2);
    expect(c.puntosGrilla).toBe(10);
    expect(c.banda).toBe('medio');
  });

  it('conteo 0: sin banda, y se informa cuánta ciudad también tiene 0', () => {
    const c = compararConCiudad(0, grilla)!;
    expect(c.banda).toBeNull();
    expect(c.percentilMenor).toBe(0);
    expect(c.percentilIgual).toBe(30);
  });

  it('máximo: banda alta y nadie por encima', () => {
    const c = compararConCiudad(13, grilla)!;
    expect(c.percentilMenor).toBe(90);
    expect(c.banda).toBe('alto');
  });

  it('por encima de todos los puntos', () => {
    const c = compararConCiudad(99, grilla)!;
    expect(c.percentilMenor).toBe(100);
    expect(c.percentilIgual).toBe(0);
  });

  it('el mínimo con conteo positivo cae en banda baja', () => {
    expect(compararConCiudad(1, [1, 2, 3, 4, 5, 6])!.banda).toBe('bajo');
  });

  it('con todos los puntos empatados no inventa banda alta', () => {
    const c = compararConCiudad(5, [5, 5, 5, 5])!;
    expect(c.percentilMenor).toBe(0);
    expect(c.percentilIgual).toBe(100);
    expect(c.banda).toBe('bajo');
  });

  it('grilla vacía devuelve null', () => {
    expect(compararConCiudad(3, [])).toBeNull();
  });

  it('mediana con cantidad par de puntos', () => {
    expect(compararConCiudad(1, [1, 2, 3, 4])!.medianaCiudad).toBe(2.5);
  });
});

describe('interpretarRespuestaUsig', () => {
  const caba = {
    direccion: 'SANTA FE AV. 1234, CABA',
    cod_partido: 'caba',
    coordenadas: { srid: 4326, x: '-58.384750', y: '-34.595701' },
  };

  it('toma x como longitud e y como latitud aunque vengan como string', () => {
    const r = interpretarRespuestaUsig({ direccionesNormalizadas: [caba] });
    expect(r.punto).toEqual({ lat: -34.595701, lon: -58.38475 });
    expect(r.direccion).toBe('SANTA FE AV. 1234, CABA');
  });

  it('con varios partidos se queda con el de CABA aunque no sea el primero', () => {
    const otro = { direccion: 'SANTA FE 1234, LUJAN', cod_partido: 'lujan', coordenadas: { x: -59.1, y: -34.5 } };
    const r = interpretarRespuestaUsig({ direccionesNormalizadas: [otro, caba] });
    expect(r.direccion).toBe('SANTA FE AV. 1234, CABA');
  });

  it('respuesta vacía con errorMessage (HTTP 200) es DIRECCION_NO_ENCONTRADA con el mensaje original', () => {
    const intento = () =>
      interpretarRespuestaUsig({ direccionesNormalizadas: [], errorMessage: 'La calle CORRIENTES no existe a la altura 99999' });
    expect(intento).toThrow(ErrorDominio);
    try {
      intento();
    } catch (e) {
      expect((e as ErrorDominio).codigo).toBe('DIRECCION_NO_ENCONTRADA');
      expect((e as ErrorDominio).message).toContain('99999');
    }
  });

  it('sin resultados de CABA es DIRECCION_FUERA_DE_CABA', () => {
    const otro = { direccion: 'X', cod_partido: 'lujan', coordenadas: { x: -59.1, y: -34.5 } };
    expect(() => interpretarRespuestaUsig({ direccionesNormalizadas: [otro] })).toThrowError(/Ciudad Autónoma/);
  });

  it('cuerpo inesperado no rompe con TypeError', () => {
    expect(() => interpretarRespuestaUsig(null)).toThrow(ErrorDominio);
    expect(() => interpretarRespuestaUsig('basura')).toThrow(ErrorDominio);
  });
});

describe('consultaParaUsig', () => {
  it('agrega CABA y normaliza espacios', () => {
    expect(consultaParaUsig('  Santa   Fe 1234 ')).toBe('Santa Fe 1234, CABA');
  });

  it('no duplica CABA', () => {
    expect(consultaParaUsig('Santa Fe 1234, caba')).toBe('Santa Fe 1234, caba');
  });
});
