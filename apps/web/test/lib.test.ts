import { afterEach, describe, expect, it, vi } from 'vitest';
import { ESPERA_POR_DEFECTO_S, leerRetryAfter, segundosHasta } from '../src/lib/cuenta-regresiva';
import { fechaLarga, formatoNumero, formatoPorcentaje, tituloDeDireccion } from '../src/lib/formato';
import { circuloGeoJson, distanciaM, puntoA } from '../src/lib/geo';
import { aplicarPreferencia, leerPreferencia, temaEfectivo } from '../src/lib/tema';
import { estaEnLaCiudad, puntoDeUrl, redondearPunto } from '../src/paginas/Explorador';
import { informeReal, NOMBRES_DE_EJEMPLOS } from './ayudas';

describe('tituloDeDireccion', () => {
  it.each([
    ['CORRIENTES AV. 1234, CABA', 'Corrientes Av. 1234'],
    ['ARTIGAS, JOSE GERVASIO, GRAL. 5139, CABA', 'Artigas, Jose Gervasio, Gral. 5139'],
    ['DON PEDRO DE MENDOZA AV. 1500, CABA', 'Don Pedro de Mendoza Av. 1500'],
    ['DE LOS CONSTITUYENTES AV. 4000, CABA', 'De los Constituyentes Av. 4000'],
    ['HONDURAS 5000, caba', 'Honduras 5000'],
    ['SANTA FE AV. 1234', 'Santa Fe Av. 1234'],
  ])('%s -> %s', (entrada, esperado) => {
    expect(tituloDeDireccion(entrada)).toBe(esperado);
  });

  it('con las direcciones reales de los ejemplos nunca queda en mayúsculas ni con el sufijo', () => {
    for (const nombre of NOMBRES_DE_EJEMPLOS) {
      const titulo = tituloDeDireccion(informeReal(nombre).direccion);
      expect(titulo, nombre).not.toMatch(/CABA/);
      expect(titulo, nombre).not.toBe(titulo.toUpperCase());
      expect(titulo, nombre).toMatch(/\d/);
    }
  });

  it('respeta las ñ y las tildes', () => {
    expect(tituloDeDireccion('CASTAÑARES AV. 4000, CABA')).toBe('Castañares Av. 4000');
    expect(tituloDeDireccion('ÁLVAREZ JONTE AV. 4000, CABA')).toBe('Álvarez Jonte Av. 4000');
  });
});

describe('formato', () => {
  it('números y porcentajes en es-AR', () => {
    expect(formatoNumero(1234567)).toBe('1.234.567');
    expect(formatoPorcentaje(99.4)).toBe('99,4');
    expect(formatoPorcentaje(0)).toBe('0,0');
  });

  it('fechaLarga', () => {
    expect(fechaLarga('2025-12-31')).toBe('31 de diciembre de 2025');
    expect(fechaLarga('2019-07-15')).toBe('15 de julio de 2019');
    expect(fechaLarga('no es una fecha')).toBe('no es una fecha');
  });
});

describe('leerRetryAfter', () => {
  it.each([
    ['42', 42],
    [' 7 ', 7],
    [null, 60],
    [undefined, 60],
    ['', 60],
    ['abc', 60],
    ['0', 60],
    ['-1', 60],
    ['1.5', 60],
    ['999999', 60],
    ['Wed, 21 Oct 2026 07:28:00 GMT', 60],
  ])('%j -> %d', (valor, esperado) => {
    expect(leerRetryAfter(valor as string | null | undefined)).toBe(esperado);
  });

  it('el valor por defecto es la ventana de la API', () => {
    expect(ESPERA_POR_DEFECTO_S).toBe(60);
  });
});

describe('segundosHasta', () => {
  it('redondea hacia arriba y nunca baja de 0', () => {
    expect(segundosHasta(10_000, 0)).toBe(10);
    expect(segundosHasta(10_000, 9_001)).toBe(1);
    expect(segundosHasta(10_000, 10_000)).toBe(0);
    expect(segundosHasta(10_000, 99_000)).toBe(0);
  });
});

describe('geometría del mapa', () => {
  const centro = { lat: -34.6037, lon: -58.3816 };

  it('puntoA a 300 m queda a 300 m', () => {
    for (const rumbo of [0, 45, 90, 180, 270]) expect(distanciaM(centro, puntoA(centro, 300, rumbo))).toBeCloseTo(300, 1);
  });

  it('el círculo es un anillo cerrado cuyos vértices están todos a radio metros', () => {
    for (const radio of [150, 300, 500]) {
      const anillo = circuloGeoJson(centro, radio).geometry.coordinates[0]!;
      expect(anillo[0]).toEqual(anillo[anillo.length - 1]);
      expect(anillo).toHaveLength(65);
      for (const [lon, lat] of anillo) expect(distanciaM(centro, { lat, lon })).toBeCloseTo(radio, 1);
    }
  });

  it('norte, sur, este y oeste caen donde corresponde', () => {
    expect(puntoA(centro, 300, 0).lat).toBeGreaterThan(centro.lat);
    expect(puntoA(centro, 300, 180).lat).toBeLessThan(centro.lat);
    expect(puntoA(centro, 300, 90).lon).toBeGreaterThan(centro.lon);
    expect(puntoA(centro, 300, 270).lon).toBeLessThan(centro.lon);
  });
});

describe('tema', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    delete document.documentElement.dataset['tema'];
  });

  it('sin localStorage (ventana privada, datos bloqueados) no se rompe y se usa el del sistema', () => {
    vi.stubGlobal('localStorage', {
      getItem: () => {
        throw new Error('bloqueado');
      },
      setItem: () => {
        throw new Error('bloqueado');
      },
      removeItem: () => {
        throw new Error('bloqueado');
      },
    });
    expect(leerPreferencia()).toBe('sistema');
    expect(() => aplicarPreferencia('oscuro')).not.toThrow();
    expect(document.documentElement.dataset['tema']).toBe('oscuro');
    expect(temaEfectivo()).toBe('oscuro');
  });

  it('elegir un tema lo guarda y lo aplica; volver a "sistema" lo quita', () => {
    aplicarPreferencia('claro');
    expect(localStorage.getItem('tema')).toBe('claro');
    expect(leerPreferencia()).toBe('claro');
    expect(document.documentElement.dataset['tema']).toBe('claro');
    aplicarPreferencia('sistema');
    expect(localStorage.getItem('tema')).toBeNull();
    expect(document.documentElement.dataset['tema']).toBeUndefined();
  });

  it('un valor guardado que no es válido se ignora', () => {
    localStorage.setItem('tema', 'fucsia');
    expect(leerPreferencia()).toBe('sistema');
    localStorage.removeItem('tema');
  });

  it('sin elección, el tema efectivo sigue a prefers-color-scheme', () => {
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('dark'), addEventListener: () => undefined, removeEventListener: () => undefined }));
    expect(temaEfectivo()).toBe('oscuro');
    vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => undefined, removeEventListener: () => undefined }));
    expect(temaEfectivo()).toBe('claro');
  });
});

describe('contorno de la Ciudad: ¿este punto está adentro?', () => {
  it.each([
    ['el Obelisco', -34.60371, -58.38156, true],
    ['Plaza Italia', -34.5805, -58.4206, true],
    ['La Boca', -34.6345, -58.3631, true],
    ['Liniers', -34.6444, -58.5206, true],
    ['Vicente López, al norte de la Gral. Paz', -34.5, -58.48, false],
    ['Avellaneda, del otro lado del Riachuelo', -34.6637, -58.3646, false],
    ['el Río de la Plata', -34.55, -58.33, false],
    ['La Matanza', -34.7, -58.6, false],
    ['el (0, 0) de un error de tipeo', 0, 0, false],
  ])('%s', (_nombre, lat, lon, adentro) => {
    expect(estaEnLaCiudad({ lat, lon })).toBe(adentro);
  });
});

describe('puntoDeUrl y redondearPunto', () => {
  it('lee dos decimales simples y nada más', () => {
    expect(puntoDeUrl('-34.6037', '-58.3816')).toEqual({ lat: -34.6037, lon: -58.3816 });
    for (const [lat, lon] of [['abc', '-58'], ['-34.6', null], [null, '-58.4'], ['1e1', '2'], ['', ''], ['-34.6 ', '-58.4'], ['--34', '-58'], ['NaN', '1']] as const) {
      expect(puntoDeUrl(lat, lon), `${lat},${lon}`).toBeNull();
    }
  });

  it('redondea a 5 decimales, como la API', () => {
    expect(redondearPunto({ lat: -34.603712345, lon: -58.381559999 })).toEqual({ lat: -34.60371, lon: -58.38156 });
  });
});
