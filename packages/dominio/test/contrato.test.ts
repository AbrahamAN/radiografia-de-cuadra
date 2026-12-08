import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  CODIGOS_ADVERTENCIA,
  CODIGOS_ERROR,
  ESQUEMA_ERROR,
  ESQUEMA_INFORME,
  RADIOS_PERMITIDOS_M,
  validarContraEsquema,
} from '../src/contrato';
import * as raiz from '../src';
import { estacionesMasCercanas } from '../src';

const ejemplo = async (nombre: string): Promise<unknown> =>
  JSON.parse(await readFile(fileURLToPath(new URL(`../../../docs/ejemplos/${nombre}`, import.meta.url)), 'utf8'));

describe('subpath contrato', () => {
  it('reexporta lo mismo que la raíz (no hay dos copias de las constantes)', () => {
    expect(RADIOS_PERMITIDOS_M).toBe(raiz.RADIOS_PERMITIDOS_M);
    expect(CODIGOS_ERROR).toBe(raiz.CODIGOS_ERROR);
    expect(CODIGOS_ADVERTENCIA).toBe(raiz.CODIGOS_ADVERTENCIA);
  });

  it('no importa proj4 ni nada de servidor: sus módulos no dependen de coordenadas ni de geo', async () => {
    const dir = fileURLToPath(new URL('../src/contrato/', import.meta.url));
    for (const archivo of ['index.ts', 'esquema.ts', 'radios.ts']) {
      const fuente = await readFile(dir + archivo, 'utf8');
      const imports = [...fuente.matchAll(/^(?:import|export)[^'"\n]*from\s+['"]([^'"]+)['"]/gm)].map((m) => m[1]!);
      for (const origen of imports) expect(origen, `${archivo} importa ${origen}`).not.toMatch(/proj4|coordenadas|\/geo$|grilla|delitos'|ruido'|consultas/);
    }
  });
});

describe('validarContraEsquema', () => {
  it.each(['informe-corrientes-1234.json', 'informe-honduras-5000.json', 'informe-av-don-pedro-de-mendoza-1500.json'])(
    'el informe real %s cumple el contrato estricto',
    async (archivo) => {
      expect(validarContraEsquema(await ejemplo(archivo), ESQUEMA_INFORME)).toEqual([]);
    },
  );

  it('modo estricto: una clave de más es un problema; modo tolerante: se ignora', async () => {
    const informe = (await ejemplo('informe-corrientes-1234.json')) as Record<string, unknown>;
    const conExtra = { ...informe, campoNuevo: 1 };
    expect(validarContraEsquema(conExtra, ESQUEMA_INFORME)).toEqual(['$.campoNuevo: no figura en el contrato']);
    expect(validarContraEsquema(conExtra, ESQUEMA_INFORME, '$', { tolerante: true })).toEqual([]);
  });

  it('el modo tolerante también ignora claves de más dentro de objetos anidados y listas', async () => {
    const informe = JSON.parse(JSON.stringify(await ejemplo('informe-corrientes-1234.json'))) as {
      indicadores: { subte: { estaciones: Record<string, unknown>[] } };
    };
    informe.indicadores.subte.estaciones[0]!['accesible'] = true;
    expect(validarContraEsquema(informe, ESQUEMA_INFORME)).toHaveLength(1);
    expect(validarContraEsquema(informe, ESQUEMA_INFORME, '$', { tolerante: true })).toEqual([]);
  });

  it('el modo tolerante NO perdona lo que falta, un tipo equivocado ni un enum inválido', async () => {
    const informe = JSON.parse(JSON.stringify(await ejemplo('informe-corrientes-1234.json'))) as Record<string, unknown>;
    const copia = (cambio: (i: Record<string, unknown>) => void): string[] => {
      const c = JSON.parse(JSON.stringify(informe)) as Record<string, unknown>;
      cambio(c);
      return validarContraEsquema(c, ESQUEMA_INFORME, '$', { tolerante: true });
    };
    expect(copia((i) => delete i['radioMetros'])).toEqual(['$.radioMetros: falta']);
    expect(copia((i) => (i['radioMetros'] = '300'))[0]).toMatch(/radioMetros: se esperaba integer/);
    expect(copia((i) => (i['radioMetros'] = 275))[0]).toMatch(/no está en el enum/);
    expect(copia((i) => (i['advertencias'] = ['INVENTADA']))[0]).toMatch(/no está en el enum/);
    expect(copia((i) => (i['indicadores'] = null))[0]).toMatch(/es null/);
  });

  it('un error de la API cumple ESQUEMA_ERROR y uno inventado, no', () => {
    expect(validarContraEsquema({ codigo: 'RADIO_INVALIDO', mensaje: 'x' }, ESQUEMA_ERROR)).toEqual([]);
    expect(validarContraEsquema({ codigo: 'OTRO', mensaje: 'x' }, ESQUEMA_ERROR)).toHaveLength(1);
    expect(validarContraEsquema({ mensaje: 'x' }, ESQUEMA_ERROR)).toEqual(['$.codigo: falta']);
  });
});

describe('punto de la estación', () => {
  it('estacionesMasCercanas devuelve la ubicación de cada estación', () => {
    const [e] = estacionesMasCercanas(
      { lat: -34.6, lon: -58.4 },
      [{ nombre: 'Lima', linea: 'A', punto: { lat: -34.609, lon: -58.38 } }],
    );
    expect(e!.punto).toEqual({ lat: -34.609, lon: -58.38 });
  });

  it('el informe real trae el punto de la estación dentro de la Ciudad', async () => {
    const informe = (await ejemplo('informe-corrientes-1234.json')) as {
      indicadores: { subte: { estaciones: { punto: { lat: number; lon: number } }[] } };
    };
    const { lat, lon } = informe.indicadores.subte.estaciones[0]!.punto;
    expect(lat).toBeGreaterThan(-34.71);
    expect(lat).toBeLessThan(-34.52);
    expect(lon).toBeGreaterThan(-58.54);
    expect(lon).toBeLessThan(-58.33);
  });
});

describe('claves peligrosas en el JSON', () => {
  it('una clave "__proto__" de más no se confunde con una propiedad del contrato', async () => {
    const informe = JSON.parse(JSON.stringify(await ejemplo('informe-corrientes-1234.json'))) as Record<string, unknown>;
    // JSON.parse crea "__proto__" como propiedad propia (no toca el prototipo).
    const conProto = JSON.parse(JSON.stringify(informe).replace(/^\{/, '{"__proto__": {"x": 1}, ')) as unknown;
    expect(Object.hasOwn(conProto as object, '__proto__')).toBe(true);
    expect(validarContraEsquema(conProto, ESQUEMA_INFORME)).toEqual(['$.__proto__: no figura en el contrato']);
    expect(validarContraEsquema(conProto, ESQUEMA_INFORME, '$', { tolerante: true })).toEqual([]);
  });

  it('las claves "constructor" y "toString" tampoco se toman por propiedades conocidas', () => {
    const roto = JSON.parse('{"codigo": "RADIO_INVALIDO", "mensaje": "x", "constructor": 1, "toString": 2}') as unknown;
    expect(validarContraEsquema(roto, ESQUEMA_ERROR)).toEqual(['$.constructor: no figura en el contrato', '$.toString: no figura en el contrato']);
  });

  it('un objeto al que le falta una clave que existe en el prototipo (por ejemplo "constructor") la sigue marcando como faltante', () => {
    const esquema = { type: 'object' as const, properties: { constructor: { type: 'string' as const } }, required: ['constructor'] };
    expect(validarContraEsquema({}, esquema)).toEqual(['$.constructor: falta']);
  });
});
