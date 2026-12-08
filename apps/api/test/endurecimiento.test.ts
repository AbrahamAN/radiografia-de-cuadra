import { readFile, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CODIGOS_ADVERTENCIA, CODIGOS_ERROR, type Poligono } from '@radiografia/dominio';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { cargarEnBase, type ResumenCarga } from '../src/carga/base';
import { filasCsv, numeroODefecto } from '../src/carga/csv';
import { ESPERADO, verificarExpectativas, type Lecturas } from '../src/carga/expectativas';
import { leerWktMultiPoligono } from '../src/carga/lectores';
import { unirComunas } from '../src/carga/limite';
import { configuracionDesdeEntorno } from '../src/http/config';
import { claveDeIp, LimiteDeUso } from '../src/http/limite-de-uso';
import { ESQUEMA_INFORME, validarContraEsquema } from '../src/http/openapi';
import { AdaptadorPostgis } from '../src/persistencia/adaptador-postgis';
import { crearAppDePrueba, datosDeLaCiudadDePrueba, geocodificadorFalso } from './ayudas/app';
import { crearBaseDePrueba } from './ayudas/pglite';

const raiz = (rel: string): string => fileURLToPath(new URL(`../../../${rel}`, import.meta.url));

describe('parser WKT estricto: nada se pierde en silencio', () => {
  it.each([
    ['3D', 'MULTIPOLYGON (((0 0 5, 1 0 5, 1 1 5, 0 0 5)))', /2 coordenadas/],
    ['vacío', 'MULTIPOLYGON EMPTY', /no soportado|vacío/],
    ['sin contenido', 'MULTIPOLYGON (EMPTY)', /vac|inválido/],
    ['paréntesis sin cerrar', 'MULTIPOLYGON (((0 0, 1 0, 1 1, 0 0)))) ', /de cierre de más/],
    ['paréntesis faltante', 'MULTIPOLYGON (((0 0, 1 0, 1 1, 0 0))', /sin cerrar/],
    ['número inválido', 'MULTIPOLYGON (((0 0, a b, 1 1, 0 0)))', /número/],
    ['anillo con pocos puntos', 'MULTIPOLYGON (((0 0, 1 1, 0 0)))', /menos de 4/],
    ['anillo sin cerrar', 'MULTIPOLYGON (((0 0, 1 0, 1 1, 2 2)))', /sin cerrar/],
    ['un solo número', 'MULTIPOLYGON (((0 0, 1, 1 1, 0 0)))', /2 coordenadas/],
    ['coma antes del contenido', 'MULTIPOLYGON ,(((0 0, 1 0, 1 1, 0 0)))', /no soportado/],
    ['coma fuera del multipolígono', 'MULTIPOLYGON (((0 0, 1 0, 1 1, 0 0))),', /coma fuera/],
  ])('rechaza %s', (_nombre, wkt, mensaje) => {
    expect(() => leerWktMultiPoligono(wkt)).toThrow(mensaje);
  });

  it('acepta tabuladores y espacios de más entre coordenadas', () => {
    const r = leerWktMultiPoligono('MULTIPOLYGON (((0\t0 ,  1   0, 1 1 ,0 0)))');
    expect(r[0]![0]).toEqual([
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 0],
    ]);
  });

  it('un polígono con hueco y otro polígono siguen leyéndose bien', () => {
    const r = leerWktMultiPoligono('MULTIPOLYGON (((0 0, 4 0, 4 4, 0 0), (1 1, 2 1, 2 2, 1 1)), ((10 10, 11 10, 11 11, 10 10)))');
    expect(r.map((p) => p.length)).toEqual([2, 1]);
  });
});

describe('CSV y números', () => {
  it('una comilla en medio de un campo sin comillas es texto y no se traga las filas siguientes', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'csv-'));
    try {
      const ruta = join(dir, 'a.csv');
      await writeFile(ruta, 'a,b,c\nab"cd,ef,gh\n1,2,3\n');
      const filas: Record<string, string>[] = [];
      for await (const f of filasCsv(ruta)) filas.push(f);
      expect(filas).toEqual([
        { a: 'ab"cd', b: 'ef', c: 'gh' },
        { a: '1', b: '2', c: '3' },
      ]);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it.each([' ', '', '0x10', 'Infinity', 'NaN', '1,5', '--1', '1.', '.5', 'NULL', 'NA'])('numeroODefecto(%j) no es un número', (texto) => {
    expect(numeroODefecto(texto)).toBeNull();
  });

  it.each([
    ['0', 0],
    ['-34.6037', -34.6037],
    [' 102710.892 ', 102710.892],
    ['1e3', 1000],
  ])('numeroODefecto(%j) = %d', (texto, esperado) => {
    expect(numeroODefecto(texto)).toBe(esperado);
  });
});

describe('IPv6 y límite de uso', () => {
  it('direcciones del mismo /64 comparten clave; otro /64, no', () => {
    const a = claveDeIp('2001:db8:1:2:aaaa:bbbb:cccc:dddd');
    expect(claveDeIp('2001:db8:1:2::1')).toBe(a);
    expect(claveDeIp('2001:DB8:1:2:1:2:3:4')).toBe(a);
    expect(claveDeIp('2001:db8:1:3::1')).not.toBe(a);
  });

  it('IPv4 y su forma mapeada en IPv6 son la misma clave; la zona se ignora', () => {
    expect(claveDeIp('203.0.113.7')).toBe('203.0.113.7');
    expect(claveDeIp('::ffff:203.0.113.7')).toBe('203.0.113.7');
    expect(claveDeIp('fe80::1%eth0')).toBe(claveDeIp('fe80::2'));
    expect(claveDeIp(undefined)).toBe('desconocida');
  });

  it('rotar direcciones dentro de un /64 no evade el límite', () => {
    const l = new LimiteDeUso(3, 60_000, () => 0);
    const resultados = Array.from({ length: 6 }, (_, i) => l.permitir(claveDeIp(`2001:db8:1:2::${i + 1}`)).permitido);
    expect(resultados).toEqual([true, true, true, false, false, false]);
  });
});

describe('configuracionDesdeEntorno', () => {
  it.each(['true', 'yes', '1.5', '-1', 'abc', '100'])('TRUST_PROXY=%j falla al arrancar en lugar de ignorarse', (valor) => {
    expect(() => configuracionDesdeEntorno({ TRUST_PROXY: valor })).toThrow(/TRUST_PROXY/);
  });

  it.each([
    [undefined, false],
    ['', false],
    ['0', false],
    ['1', 1],
    ['2', 2],
  ])('TRUST_PROXY=%j', (valor, esperado) => {
    expect(configuracionDesdeEntorno({ TRUST_PROXY: valor }).confiarEnProxy).toBe(esperado);
  });

  it('CORS_ORIGINS descarta "*" y los vacíos; sin definir deniega todo', () => {
    expect(configuracionDesdeEntorno({ CORS_ORIGINS: 'https://a.test, *, ,https://b.test' }).origenesPermitidos).toEqual(['https://a.test', 'https://b.test']);
    expect(configuracionDesdeEntorno({}).origenesPermitidos).toEqual([]);
  });

  it('PORT inválido cae al valor por defecto', () => {
    expect(configuracionDesdeEntorno({ PORT: 'abc' }).puerto).toBe(3000);
    expect(configuracionDesdeEntorno({ PORT: '8080' }).puerto).toBe(8080);
  });
});

describe('verificarExpectativas', () => {
  const lecturas: Lecturas = {
    delitosLeidos: ESPERADO.delitosLeidos,
    reclamosLeidos: 1_458_570,
    comunas: ESPERADO.comunas,
    sectores: { ...ESPERADO.sectores },
    estaciones: ESPERADO.estaciones,
  };
  const resumen = (): ResumenCarga => ({
    delitos: { ...ESPERADO.delitosPorDefecto, guardadas: ESPERADO.delitosGuardados },
    ruido: { ...ESPERADO.ruido },
    sectores: ESPERADO.sectores.total,
    estaciones: ESPERADO.estaciones,
    grilla: { puntos: ESPERADO.grilla.puntos, circuloCompleto: { ...ESPERADO.grilla.circuloCompleto } },
  });

  it('con los totales verificados no se queja', () => {
    expect(() => verificarExpectativas(lecturas, resumen())).not.toThrow();
  });

  it('con una fuente cambiada lista cada diferencia y manda a revisar docs/fuentes.md', () => {
    const r = resumen();
    r.delitos.validas -= 5;
    r.ruido.filas += 1;
    expect(() => verificarExpectativas({ ...lecturas, estaciones: 91 }, r)).toThrowError(/La fuente cambió; revisá docs\/fuentes\.md[\s\S]*delitos \(4 tipos\) válidas[\s\S]*reclamos de ruido en la ventana[\s\S]*estaciones de subte/);
  });

  it('la grilla tolera ±1% pero no más', () => {
    const r = resumen();
    r.grilla.puntos = Math.round(ESPERADO.grilla.puntos * 1.005);
    expect(() => verificarExpectativas(lecturas, r)).not.toThrow();
    r.grilla.puntos = Math.round(ESPERADO.grilla.puntos * 1.02);
    expect(() => verificarExpectativas(lecturas, r)).toThrowError(/puntos de la grilla/);
  });

  it('se controlan los 8 radios', () => {
    const r = resumen();
    r.grilla.circuloCompleto[350] = 100;
    expect(() => verificarExpectativas(lecturas, r)).toThrowError(/350 m/);
  });
});

describe('SQL: borde, tolerancia y límite', () => {
  it('el círculo no es completo para un centro fuera del límite, ni siquiera a menos de 50 m', async () => {
    const db = await crearBaseDePrueba();
    try {
      await cargarEnBase(db, datosDeLaCiudadDePrueba());
      const postgis = new AdaptadorPostgis(db);
      // El límite de prueba es el cuadrado -34,62..-34,58 / -58,42..-58,38. Un punto ~30 m al norte queda afuera.
      expect(await postgis.circuloCompleto({ lat: -34.58 + 0.00027, lon: -58.4 }, 150)).toBe(false);
      expect(await postgis.circuloCompleto({ lat: -34.5, lon: -58.4 }, 150)).toBe(false);
      expect(await postgis.circuloCompleto({ lat: -34.6, lon: -58.4 }, 150)).toBe(true);
    } finally {
      await db.cerrar();
    }
  });

  it('la carga acepta un hecho a ~30 m afuera del límite y descarta uno a ~110 m', async () => {
    const db = await crearBaseDePrueba();
    try {
      const datos = datosDeLaCiudadDePrueba();
      datos.delitos = [
        { tipo: 'Robo', lat: -34.58 + 0.00027, lon: -58.4 },
        { tipo: 'Robo', lat: -34.58 + 0.001, lon: -58.4 },
      ];
      const resumen = await cargarEnBase(db, datos);
      expect(resumen.delitos).toEqual({ filas: 2, descartadas: 1, validas: 1, guardadas: 1 });
    } finally {
      await db.cerrar();
    }
  });
});

describe('unirComunas', () => {
  const cuadro = (lat0: number, lon0: number, lado: number): Poligono => [
    [
      [lon0, lat0],
      [lon0 + lado, lat0],
      [lon0 + lado, lat0 + lado],
      [lon0, lat0 + lado],
      [lon0, lat0],
    ],
  ];
  const hueco = (lat0: number, lon0: number, lado: number) => cuadro(lat0, lon0, lado)[0]!;

  it('la unión contiene a las dos comunas y no pierde ninguna', async () => {
    const db = await crearBaseDePrueba();
    try {
      const izquierda = cuadro(-34.62, -58.42, 0.02);
      const derecha = cuadro(-34.62, -58.4, 0.02);
      const { limite } = await unirComunas(db, [[izquierda], [derecha]]);
      const lons = limite.flatMap((p) => p[0]!.map((c) => c[0]));
      expect(Math.min(...lons)).toBeCloseTo(-58.42, 6);
      expect(Math.max(...lons)).toBeCloseTo(-58.38, 6);
      expect(limite).toHaveLength(1); // una sola pieza: se unieron
    } finally {
      await db.cerrar();
    }
  });

  it('descarta las astillas de menos de 1.000 m² y conserva los huecos reales', async () => {
    const db = await crearBaseDePrueba();
    try {
      const conHuecos: Poligono = [
        cuadro(-34.62, -58.42, 0.04)[0]!,
        hueco(-34.6, -58.4, 0.00001), // ~1 m x 1 m: astilla
        hueco(-34.61, -58.41, 0.001), // ~110 m x 92 m: hueco real
      ];
      const { limite, anillosInterioresDescartados } = await unirComunas(db, [[conHuecos]]);
      expect(anillosInterioresDescartados).toBe(1);
      expect(limite).toHaveLength(1);
      expect(limite[0]).toHaveLength(2); // exterior + el hueco real
    } finally {
      await db.cerrar();
    }
  });

  it('sin comunas falla con un mensaje claro', async () => {
    const db = await crearBaseDePrueba();
    try {
      await expect(unirComunas(db, [])).rejects.toThrow(/No hay comunas/);
    } finally {
      await db.cerrar();
    }
  });
});

describe('comportamiento HTTP bajo carga y entradas hostiles', () => {
  it('un texto con SQL llega al geocodificador y a la base como parámetros: las tablas siguen intactas', async () => {
    const g = geocodificadorFalso(); // resuelve bien: el informe SÍ consulta la base
    const c = await crearAppDePrueba({ geocodificador: g });
    try {
      const sql = "x'); DROP TABLE delito; DROP TABLE reclamo_ruido; --";
      const r = await request(c.app.getHttpServer()).get('/v1/informe').query({ direccion: sql });
      expect(r.status).toBe(200);
      expect(g.llamadas).toEqual([sql]);
      for (const tabla of ['delito', 'reclamo_ruido', 'sector_anegamiento', 'estacion_subte', 'limite_caba']) {
        const { rows } = await c.db.query<{ n: number }>(`SELECT count(*)::int AS n FROM ${tabla}`);
        expect(rows[0]!.n).toBeGreaterThan(0);
      }
    } finally {
      await c.cerrar();
    }
  });

  it('pedidos simultáneos de la misma dirección (con otra escritura) comparten una sola consulta', async () => {
    const g = geocodificadorFalso();
    const c = await crearAppDePrueba({ geocodificador: g });
    try {
      const pedir = (direccion: string) => request(c.app.getHttpServer()).get('/v1/informe').query({ direccion });
      const respuestas = await Promise.all([pedir('Av. Corrientes 1234'), pedir('av corrientes 1234'), pedir('AV. CORRIENTES  1234'), pedir('Av. Corrientes 1234')]);
      expect(respuestas.map((r) => r.status)).toEqual([200, 200, 200, 200]);
      expect(g.llamadas).toHaveLength(1);
    } finally {
      await c.cerrar();
    }
  });

  it('/v1/salud no consulta la base más de una vez cada 5 s aunque la inunden', async () => {
    let consultas = 0;
    const c = await crearAppDePrueba({
      comprobarBase: async () => {
        consultas++;
        return true;
      },
    });
    try {
      await Promise.all(Array.from({ length: 20 }, () => request(c.app.getHttpServer()).get('/v1/salud')));
      expect(consultas).toBe(1);
    } finally {
      await c.cerrar();
    }
  });

  it('/v1/salud con la base colgada responde 503 en pocos segundos', async () => {
    const c = await crearAppDePrueba({ comprobarBase: () => new Promise<boolean>(() => undefined) });
    try {
      const t0 = Date.now();
      const r = await request(c.app.getHttpServer()).get('/v1/salud');
      expect(r.status).toBe(503);
      expect(Date.now() - t0).toBeLessThan(5_000);
    } finally {
      await c.cerrar();
    }
  });

  it('manda X-Content-Type-Options: nosniff', async () => {
    const c = await crearAppDePrueba();
    try {
      const r = await request(c.app.getHttpServer()).get('/v1/salud');
      expect(r.headers['x-content-type-options']).toBe('nosniff');
    } finally {
      await c.cerrar();
    }
  });
});

describe('el contrato y la documentación dicen lo mismo que el código', () => {
  it('los códigos de error del dominio son exactamente los que documentamos', () => {
    expect([...CODIGOS_ERROR].sort()).toEqual(
      [
        'DIRECCION_FUERA_DE_CABA',
        'DIRECCION_NO_ENCONTRADA',
        'ERROR_INTERNO',
        'GEOCODIFICADOR_NO_DISPONIBLE',
        'LIMITE_DE_USO_EXCEDIDO',
        'PARAMETRO_INVALIDO',
        'RADIO_INVALIDO',
        'RUTA_NO_ENCONTRADA',
      ].sort(),
    );
    expect([...CODIGOS_ADVERTENCIA].sort()).toEqual(
      ['DATOS_2025_EN_REVISION', 'DATO_2019', 'RADIO_CORTADO_POR_LIMITE', 'SIN_COMPARACION_ANUAL', 'UBICACION_APROXIMADA'].sort(),
    );
  });

  it('docs/api-diseno.md lista cada código de error y de advertencia con su estado HTTP', async () => {
    const md = await readFile(raiz('docs/api-diseno.md'), 'utf8');
    const estados: Record<string, number> = {
      PARAMETRO_INVALIDO: 400,
      RADIO_INVALIDO: 400,
      DIRECCION_NO_ENCONTRADA: 404,
      DIRECCION_FUERA_DE_CABA: 422,
      LIMITE_DE_USO_EXCEDIDO: 429,
      RUTA_NO_ENCONTRADA: 404,
      ERROR_INTERNO: 500,
      GEOCODIFICADOR_NO_DISPONIBLE: 503,
    };
    for (const codigo of CODIGOS_ERROR) {
      const fila = md.split('\n').find((l) => l.startsWith(`| \`${codigo}\``));
      expect(fila, `falta ${codigo} en docs/api-diseno.md`).toBeDefined();
      expect(fila).toContain(`| ${estados[codigo]} |`);
    }
    for (const codigo of CODIGOS_ADVERTENCIA) expect(md, `falta ${codigo}`).toContain(`\`${codigo}\``);
  });

  it('el ejemplo real de docs/ejemplos cumple el contrato', async () => {
    const ejemplo = JSON.parse(await readFile(raiz('docs/ejemplos/informe-corrientes-1234.json'), 'utf8')) as unknown;
    expect(validarContraEsquema(ejemplo, ESQUEMA_INFORME)).toEqual([]);
  });

  it('el OpenAPI documenta, para /v1/informe, cada estado de error con el esquema de error', async () => {
    const c = await crearAppDePrueba();
    try {
      const r = await request(c.app.getHttpServer()).get('/docs-json');
      const respuestas = r.body.paths['/v1/informe'].get.responses as Record<string, { content?: Record<string, { schema: { properties: { codigo: { enum: string[] } } } }> }>;
      expect(Object.keys(respuestas).sort()).toEqual(['200', '400', '404', '422', '429', '503']);
      for (const estado of ['400', '404', '422', '429', '503']) {
        const enumDocumentado = respuestas[estado]!.content!['application/json']!.schema.properties.codigo.enum;
        // Lista escrita a mano: si alguien agrega o saca un código del dominio, este test obliga a revisar el contrato.
        expect([...enumDocumentado].sort()).toEqual(
          [
            'DIRECCION_FUERA_DE_CABA',
            'DIRECCION_NO_ENCONTRADA',
            'ERROR_INTERNO',
            'GEOCODIFICADOR_NO_DISPONIBLE',
            'LIMITE_DE_USO_EXCEDIDO',
            'PARAMETRO_INVALIDO',
            'RADIO_INVALIDO',
            'RUTA_NO_ENCONTRADA',
          ].sort(),
        );
      }
    } finally {
      await c.cerrar();
    }
  });
});
