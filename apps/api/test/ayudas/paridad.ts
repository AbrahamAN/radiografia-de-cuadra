import {
  circuloCompleto,
  consultasEnMemoria,
  contarDelitos,
  contarRuido,
  generarGrilla,
  informeDesdeConsultas,
  limiteDesdePoligonos,
  prepararDelitos,
  prepararRuido,
  type DatosCiudad,
  type Estacion,
  type Poligono,
  type Punto,
  type Reclamo,
  type SectorAnegamiento,
  type TipoDelito,
} from '@radiografia/dominio';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { cargarEnBase, type DelitoCrudo } from '../../src/carga/base';
import { AdaptadorPostgis } from '../../src/persistencia/adaptador-postgis';
import type { DbTransaccional } from '../../src/persistencia/db';

/** Generador pseudoaleatorio con semilla: los datos sintéticos son siempre los mismos. */
function mulberry32(semilla: number): () => number {
  let a = semilla;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const LAT = [-34.62, -34.58] as const;
const LON = [-58.42, -58.38] as const;
const LIMITE: Poligono[] = [
  [
    [
      [LON[0], LAT[0]],
      [LON[1], LAT[0]],
      [LON[1], LAT[1]],
      [LON[0], LAT[1]],
      [LON[0], LAT[0]],
    ],
  ],
];

const COMERCIAL = 'Ruidos molestos provenientes de fuentes fijas de establecimientos que ejerzan actividades económicas.';
const NO_COMERCIAL = 'Ruidos Molestos y Vibraciones proveniente de fuentes fijas de establecimientos que NO ejerzan actividades económicas y fuentes móviles';
const OTRAS = ['CHAPA METÁLICA: Ajuste por ruidos molestos', 'Consulta técnica (RAC) registro de actividades catalogadas', 'Recolección de residuos fuera del contenedor'];
const TIPOS: TipoDelito[] = ['Homicidios', 'Robo', 'Hurto', 'Lesiones', 'Amenazas', 'Vialidad'];

function datosSinteticos() {
  const azar = mulberry32(20261208);
  const entre = (a: number, b: number): number => a + (b - a) * azar();
  // Un poco más grande que el límite: hay puntos afuera, dentro de la tolerancia y lejos.
  const lat = (): number => entre(LAT[0] - 0.003, LAT[1] + 0.003);
  const lon = (): number => entre(LON[0] - 0.003, LON[1] + 0.003);

  const delitos: DelitoCrudo[] = Array.from({ length: 2500 }, (_, i) => {
    const tipo = TIPOS[Math.floor(azar() * TIPOS.length)]!;
    if (i % 97 === 0) return { tipo, lat: 0, lon: 0 };
    if (i % 89 === 0) return { tipo, lat: null, lon: null };
    return { tipo, lat: lat(), lon: lon(), fecha: '2025-06-01', subtipo: 'x' };
  });

  const prestaciones = [COMERCIAL, NO_COMERCIAL, ...OTRAS];
  const reclamos: Reclamo[] = Array.from({ length: 1200 }, (_, i) => {
    const prestacion = prestaciones[Math.floor(azar() * prestaciones.length)]!;
    const anio = i % 11 === 0 ? 2024 : 2025;
    const punto: Punto | null = i % 53 === 0 ? null : { lat: lat(), lon: lon() };
    return { prestacion, fechaIngreso: `${anio}-0${1 + (i % 9)}-15`, punto };
  });

  const cuadro = (lat0: number, lon0: number, lado: number): Poligono => [
    [
      [lon0, lat0],
      [lon0 + lado, lat0],
      [lon0 + lado, lat0 + lado],
      [lon0, lat0 + lado],
      [lon0, lat0],
    ],
  ];
  const sectores: SectorAnegamiento[] = [
    { clasif: 'Sector Crítico', poligonos: [cuadro(-34.605, -58.405, 0.004), cuadro(-34.615, -58.395, 0.002)] },
    { clasif: 'Sector a monitorear', poligonos: [cuadro(-34.59, -58.415, 0.003)] },
  ];

  const estaciones: Estacion[] = Array.from({ length: 15 }, (_, i) => ({
    nombre: i % 5 === 0 ? 'Retiro' : `Estación ${i}`,
    linea: 'ABCDEH'[i % 6]!,
    punto: { lat: entre(LAT[0], LAT[1]), lon: entre(LON[0], LON[1]) },
  }));
  return { delitos, reclamos, sectores, estaciones };
}

const RADIOS = [150, 300, 500];
const AHORA = new Date('2026-12-08T12:00:00.000Z');

export type BaseParaProbar = DbTransaccional & { cerrar(): Promise<void> };

/**
 * Define las pruebas de paridad entre el adaptador PostGIS y la referencia en memoria, para la base que se le pase:
 * PGlite en los tests locales y un PostgreSQL con PostGIS real en el CI.
 */
export function probarParidad(nombre: string, crearDb: () => Promise<BaseParaProbar>, opciones: { saltear?: boolean } = {}): void {
  const grupo = opciones.saltear ? describe.skip : describe;
  grupo(nombre, () => {
    const base = datosSinteticos();
    const limite = limiteDesdePoligonos(LIMITE);
    const delitosMem = prepararDelitos(base.delitos, undefined, limite);
    const ruidoMem = prepararRuido(base.reclamos, undefined, limite);
    let db: BaseParaProbar;
    let postgis: AdaptadorPostgis;

    function memoria(radio: number) {
      const puntos = generarGrilla(LIMITE).filter((p) => circuloCompleto(p, radio, limite));
      const datos: DatosCiudad = {
        delitos: delitosMem,
        ruido: ruidoMem,
        sectores: base.sectores,
        estaciones: base.estaciones,
        limite,
        grilla: {
          radioMetros: radio,
          delitos: puntos.map((p) => contarDelitos(delitosMem.validos, p, radio).total),
          ruido: puntos.map((p) => contarRuido(ruidoMem.validos, p, radio).total),
        },
      };
      return consultasEnMemoria(datos);
    }

    beforeAll(async () => {
      db = await crearDb();
      await cargarEnBase(db, { limite: LIMITE, ...base });
      postgis = new AdaptadorPostgis(db);
    });
    afterAll(async () => db.cerrar());

    const azar = mulberry32(7);
    const direcciones: Punto[] = [
      ...Array.from({ length: 25 }, () => ({
        lat: LAT[0] + (LAT[1] - LAT[0]) * azar(),
        lon: LON[0] + (LON[1] - LON[0]) * azar(),
      })),
      { lat: LAT[1] - 0.0004, lon: -58.4 }, // pegada al borde norte
      { lat: -34.6, lon: LON[0] + 0.0003 }, // pegada al borde oeste
      { lat: -34.607, lon: -58.403 }, // adentro de un sector crítico
    ];

    it('el universo y los totales cargados coinciden', async () => {
      expect(await postgis.universo()).toEqual(await memoria(300).universo());
    });

    it.each(RADIOS)('los conteos por punto de la grilla con círculo completo coinciden (radio %i)', async (radio) => {
      const sql = await postgis.conteosGrilla(radio);
      const ref = await memoria(radio).conteosGrilla(radio);
      expect(sql.delitos.length).toBeGreaterThan(0);
      expect([...sql.delitos].sort((a, b) => a - b)).toEqual([...ref.delitos].sort((a, b) => a - b));
      expect([...sql.ruido].sort((a, b) => a - b)).toEqual([...ref.ruido].sort((a, b) => a - b));
    });

    it.each(RADIOS)('el informe completo es el mismo en todas las direcciones (radio %i)', async (radio) => {
      const ref = memoria(radio);
      for (const centro of direcciones) {
        const entrada = { direccion: 'prueba', centro, radioMetros: radio, ahora: AHORA };
        const a = await informeDesdeConsultas(postgis, entrada);
        const b = await informeDesdeConsultas(ref, entrada);

        // La distancia a un sector se mide en un plano local en el dominio y sobre la esfera en SQL.
        const da = a.indicadores.inundaciones.resultado.distanciaASectorMetros;
        const db_ = b.indicadores.inundaciones.resultado.distanciaASectorMetros;
        if (da !== null && db_ !== null) expect(Math.abs(da - db_)).toBeLessThan(0.5);
        a.indicadores.inundaciones.resultado.distanciaASectorMetros = null;
        b.indicadores.inundaciones.resultado.distanciaASectorMetros = null;
        a.indicadores.inundaciones.texto = [];
        b.indicadores.inundaciones.texto = [];

        // PostGIS devuelve las distancias con 8 decimales; se comparan a la milésima de metro.
        for (const informe of [a, b]) {
          for (const e of informe.indicadores.subte.estaciones) e.distanciaMetros = Math.round(e.distanciaMetros * 1000) / 1000;
        }

        expect(a).toEqual(b);
      }
    });

    it('el círculo completo coincide con el dominio también pegado al borde', async () => {
      for (const radio of RADIOS) {
        for (const centro of direcciones) {
          expect(await postgis.circuloCompleto(centro, radio)).toBe(await memoria(radio).circuloCompleto(centro, radio));
        }
      }
    });
  });
}
