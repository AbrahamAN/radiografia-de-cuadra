import type { INestApplication } from '@nestjs/common';
import { ErrorDominio, type DireccionResuelta, type Geocodificador, type Poligono, type Reclamo } from '@radiografia/dominio';
import { cargarEnBase, type DatosParaCargar } from '../../src/carga/base';
import { crearApp } from '../../src/http/app';
import type { Configuracion } from '../../src/http/config';
import { AdaptadorPostgis } from '../../src/persistencia/adaptador-postgis';
import { RepositorioFuentesSql } from '../../src/persistencia/repositorio-fuentes';
import { crearBaseDePrueba } from './pglite';

const cuadro = (lat0: number, lon0: number, lado: number): Poligono => [
  [
    [lon0, lat0],
    [lon0 + lado, lat0],
    [lon0 + lado, lat0 + lado],
    [lon0, lat0 + lado],
    [lon0, lat0],
  ],
];

const COMERCIAL = 'Ruidos molestos provenientes de fuentes fijas de establecimientos que ejerzan actividades económicas.';

/** Una ciudad chica y conocida: un cuadrado de ~4,4 km con unos pocos hechos. */
export function datosDeLaCiudadDePrueba(): DatosParaCargar {
  const reclamos: Reclamo[] = [
    { prestacion: COMERCIAL, fechaIngreso: '2025-03-03', punto: { lat: -34.6005, lon: -58.4 } },
    { prestacion: COMERCIAL, fechaIngreso: '2025-04-03', punto: { lat: -34.61, lon: -58.39 } },
  ];
  return {
    limite: [cuadro(-34.62, -58.42, 0.04)],
    delitos: [
      { tipo: 'Robo', lat: -34.6005, lon: -58.4 },
      { tipo: 'Hurto', lat: -34.601, lon: -58.4005 },
      { tipo: 'Lesiones', lat: -34.612, lon: -58.39 },
      { tipo: 'Amenazas', lat: -34.6, lon: -58.4 },
    ],
    reclamos,
    sectores: [{ clasif: 'Sector Crítico', poligonos: [cuadro(-34.605, -58.405, 0.004)] }],
    estaciones: [
      { nombre: 'Lima', linea: 'A', punto: { lat: -34.609, lon: -58.38 } },
      { nombre: 'Retiro', linea: 'C', punto: { lat: -34.595, lon: -58.41 } },
    ],
    metas: [
      { fuente: 'delitos', bytes: 123, sha256: 'a'.repeat(64), filas: 4, descartadas: 0 },
      { fuente: 'ruido', bytes: 456, sha256: 'b'.repeat(64), filas: 2, descartadas: 0 },
    ],
  };
}

export const DIRECCION_CONOCIDA: DireccionResuelta = {
  direccion: 'SANTA FE AV. 1234, CABA',
  punto: { lat: -34.6, lon: -58.4 },
};

export interface GeocodificadorEspia extends Geocodificador {
  llamadas: string[];
}

/** Geocodificador falso: resuelve una dirección conocida o falla con lo que se le pida. */
export function geocodificadorFalso(comportamiento: 'ok' | ErrorDominio | Error = 'ok'): GeocodificadorEspia {
  const llamadas: string[] = [];
  return {
    llamadas,
    async geocodificar(direccion) {
      llamadas.push(direccion);
      if (comportamiento !== 'ok') throw comportamiento;
      return DIRECCION_CONOCIDA;
    },
  };
}

export async function crearAppDePrueba(
  opciones: {
    geocodificador?: Geocodificador;
    configuracion?: Partial<Configuracion>;
    comprobarBase?: () => Promise<boolean>;
    reloj?: () => number;
  } = {},
): Promise<{ app: INestApplication; db: Awaited<ReturnType<typeof crearBaseDePrueba>>; cerrar(): Promise<void> }> {
  const db = await crearBaseDePrueba();
  await cargarEnBase(db, datosDeLaCiudadDePrueba());
  const app = await crearApp({
    consultas: new AdaptadorPostgis(db),
    geocodificador: opciones.geocodificador ?? geocodificadorFalso(),
    repositorioFuentes: new RepositorioFuentesSql(db),
    comprobarBase: opciones.comprobarBase ?? (async () => (await db.query('SELECT 1')).rows.length === 1),
    configuracion: { limiteDeUso: { pedidos: 1000, ventanaMs: 60_000 }, ...opciones.configuracion },
    ...(opciones.reloj ? { reloj: opciones.reloj } : {}),
  });
  await app.init();
  return {
    app,
    db,
    cerrar: async () => {
      await app.close();
      await db.cerrar();
    },
  };
}
