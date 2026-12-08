import { contarDelitos, type ConteoDelitos, type UniversoDelitos } from './delitos';
import type { CodigoAdvertencia } from './errores';
import { ErrorDominio } from './errores';
import { circuloCompleto, type Limite } from './geo';
import { evaluarInundaciones, type ResultadoInundaciones } from './inundaciones';
import { compararConCiudad, type Comparacion } from './percentil';
import { contarRuido, type ConteoRuido, type UniversoRuido } from './ruido';
import { estacionesMasCercanas, type EstacionCercana } from './subte';
import { VENTANA_2025, type Estacion, type Punto, type SectorAnegamiento, type VentanaTemporal } from './tipos';

export const RADIO_POR_DEFECTO_M = 300;
export const RADIO_MINIMO_M = 150;
export const RADIO_MAXIMO_M = 500;
export const RADIO_PASO_M = 50;

/** Radios permitidos: 150, 200, ... 500. La grilla del percentil se precalcula para cada uno. */
export const RADIOS_PERMITIDOS_M: readonly number[] = Array.from(
  { length: (RADIO_MAXIMO_M - RADIO_MINIMO_M) / RADIO_PASO_M + 1 },
  (_, i) => RADIO_MINIMO_M + i * RADIO_PASO_M,
);

export interface Fuente {
  nombre: string;
  url: string;
  licencia: string;
  /** Fecha del dato más reciente que se usa. */
  fechaDato: string;
}

export const FUENTES = {
  delitos: {
    nombre: 'Delitos (Mapa del Delito), Ministerio de Justicia y Seguridad',
    url: 'https://data.buenosaires.gob.ar/dataset/delitos',
    licencia: 'Creative Commons Attribution (CC-BY)',
    fechaDato: '2025-12-31',
  },
  ruido: {
    nombre: 'Sistema Único de Atención Ciudadana (SUACI) / BA Colaborativa',
    url: 'https://data.buenosaires.gob.ar/dataset/sistema-unico-atencion-ciudadana',
    licencia: 'CC-BY-2.5-AR',
    fechaDato: '2025-12-31',
  },
  inundaciones: {
    nombre: 'Sitios pasibles de anegamiento por precipitación',
    url: 'https://data.buenosaires.gob.ar/dataset/sitios-posibles-anegamiento',
    licencia: 'CC-BY-2.5-AR',
    fechaDato: '2019-07-15',
  },
  subte: {
    nombre: 'Estaciones de subte (SBASE)',
    url: 'https://data.buenosaires.gob.ar/dataset/subte-estaciones',
    licencia: 'CC-BY-2.5-AR',
    fechaDato: '2022-11-15',
  },
} as const satisfies Record<string, Fuente>;

export const ATRIBUCION = 'Datos: Gobierno de la Ciudad de Buenos Aires, BA Data. Licencias CC-BY indicadas por fuente.';

/** Conteos de la grilla de la ciudad, calculados con el mismo radio que el informe. */
export interface GrillaCiudad {
  radioMetros: number;
  delitos: readonly number[];
  ruido: readonly number[];
}

export interface DatosCiudad {
  delitos: UniversoDelitos;
  ruido: UniversoRuido;
  sectores: readonly SectorAnegamiento[];
  estaciones: readonly Estacion[];
  limite: Limite;
  grilla: GrillaCiudad;
}

export interface EntradaInforme {
  direccion: string;
  centro: Punto;
  radioMetros?: number;
  ventana?: VentanaTemporal;
  datos: DatosCiudad;
}

export interface IndicadorDelitos {
  conteo: ConteoDelitos;
  universo: { filas: number; descartadas: number; validas: number };
  comparacion: Comparacion | null;
  texto: string[];
  advertencias: CodigoAdvertencia[];
  fuente: Fuente;
}

export interface IndicadorRuido {
  conteo: ConteoRuido;
  universo: { filas: number; sinUbicacion: number };
  comparacion: Comparacion | null;
  texto: string[];
  advertencias: CodigoAdvertencia[];
  fuente: Fuente;
}

export interface IndicadorInundaciones {
  resultado: ResultadoInundaciones;
  texto: string[];
  advertencias: CodigoAdvertencia[];
  fuente: Fuente;
}

export interface IndicadorSubte {
  estaciones: EstacionCercana[];
  texto: string[];
  advertencias: CodigoAdvertencia[];
  fuente: Fuente;
}

export interface Informe {
  direccion: string;
  centro: Punto;
  radioMetros: number;
  ventana: VentanaTemporal;
  indicadores: {
    delitos: IndicadorDelitos;
    ruido: IndicadorRuido;
    inundaciones: IndicadorInundaciones;
    subte: IndicadorSubte;
  };
  advertencias: CodigoAdvertencia[];
  atribucion: string;
}

const formatoPct = (n: number): string => n.toLocaleString('es-AR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const formatoNum = (n: number): string => n.toLocaleString('es-AR');

function textoComparacion(conteo: number, c: Comparacion | null, sustantivo: 'hechos' | 'reclamos'): string[] {
  if (!c) return [];
  if (conteo === 0) {
    return [`0 ${sustantivo}; el ${formatoPct(c.percentilIgual)}% de la ciudad también tiene 0 en este radio.`];
  }
  return [
    `El ${formatoPct(c.percentilMenor)}% de la ciudad tiene menos ${sustantivo} que esta zona; el ${formatoPct(c.percentilIgual)}% tiene lo mismo (mediana de la ciudad: ${formatoNum(c.medianaCiudad)}, sobre ${formatoNum(c.puntosGrilla)} puntos).`,
  ];
}

export function validarRadio(radioMetros: number): void {
  if (!RADIOS_PERMITIDOS_M.includes(radioMetros)) {
    throw new ErrorDominio(
      'RADIO_INVALIDO',
      `El radio tiene que ser uno de: ${RADIOS_PERMITIDOS_M.join(', ')} metros.`,
    );
  }
}

export function generarInforme(entrada: EntradaInforme): Informe {
  const radio = entrada.radioMetros ?? RADIO_POR_DEFECTO_M;
  validarRadio(radio);
  const { centro, datos } = entrada;
  const ventana = entrada.ventana ?? VENTANA_2025;
  const mismaGrilla = datos.grilla.radioMetros === radio;

  const cortado = !circuloCompleto(centro, radio, datos.limite);
  const advertenciasGlobales: CodigoAdvertencia[] = cortado ? ['RADIO_CORTADO_POR_LIMITE'] : [];
  const textoBorde = cortado ? ['Parte del radio queda fuera de la Ciudad; el conteo puede ser menor.'] : [];

  // Delitos
  const conteoDelitos = contarDelitos(datos.delitos.validos, centro, radio);
  const comparacionDelitos = mismaGrilla ? compararConCiudad(conteoDelitos.total, datos.grilla.delitos) : null;
  const delitos: IndicadorDelitos = {
    conteo: conteoDelitos,
    universo: {
      filas: datos.delitos.filas,
      descartadas: datos.delitos.descartadas,
      validas: datos.delitos.validos.length,
    },
    comparacion: comparacionDelitos,
    texto: [
      `Hechos registrados en el Mapa del Delito dentro de ${radio} m: ${formatoNum(conteoDelitos.total)} (ubicación aproximada, datos 2025 preliminares).`,
      ...textoComparacion(conteoDelitos.total, comparacionDelitos, 'hechos'),
      ...textoBorde,
    ],
    advertencias: ['UBICACION_APROXIMADA', 'DATOS_2025_EN_REVISION', 'SIN_COMPARACION_ANUAL'],
    fuente: FUENTES.delitos,
  };

  // Ruido
  const conteoRuido = contarRuido(datos.ruido.validos, centro, radio);
  const comparacionRuido = mismaGrilla ? compararConCiudad(conteoRuido.total, datos.grilla.ruido) : null;
  const ruido: IndicadorRuido = {
    conteo: conteoRuido,
    universo: { filas: datos.ruido.filas, sinUbicacion: datos.ruido.sinUbicacion },
    comparacion: comparacionRuido,
    texto: [
      `Reclamos de ruido y vibraciones al sistema de atención ciudadana dentro de ${radio} m durante 2025: ${formatoNum(conteoRuido.total)}. Refleja cuánto se reclama, no cuánto ruido hay.`,
      ...textoComparacion(conteoRuido.total, comparacionRuido, 'reclamos'),
      ...textoBorde,
    ],
    advertencias: ['SIN_COMPARACION_ANUAL'],
    fuente: FUENTES.ruido,
  };

  // Inundaciones
  const resultado = evaluarInundaciones(centro, datos.sectores);
  const inundaciones: IndicadorInundaciones = {
    resultado,
    texto: resultado.dentroDeSector
      ? [`La dirección está dentro de una zona identificada como "${resultado.clasif}" en el relevamiento de 2019.`]
      : [
          'La dirección no figura en el relevamiento de 2019.',
          ...(resultado.distanciaASectorMetros === null
            ? []
            : [`El sector más cercano del relevamiento queda a ${formatoNum(Math.round(resultado.distanciaASectorMetros))} m.`]),
        ],
    advertencias: ['DATO_2019'],
    fuente: FUENTES.inundaciones,
  };

  // Subte
  const cercanas = estacionesMasCercanas(centro, datos.estaciones, 1);
  const subte: IndicadorSubte = {
    estaciones: cercanas,
    texto: cercanas.map(
      (e) =>
        `Estación más cercana: ${e.nombre} (línea ${e.linea}), a ${formatoNum(Math.round(e.distanciaMetros))} m en línea recta (según archivo de 2022-11).`,
    ),
    advertencias: [],
    fuente: FUENTES.subte,
  };

  return {
    direccion: entrada.direccion,
    centro,
    radioMetros: radio,
    ventana,
    indicadores: { delitos, ruido, inundaciones, subte },
    advertencias: advertenciasGlobales,
    atribucion: ATRIBUCION,
  };
}

/** Todas las frases que el informe le muestra a la persona. */
export function textosDelInforme(informe: Informe): string[] {
  const { delitos, ruido, inundaciones, subte } = informe.indicadores;
  return [...delitos.texto, ...ruido.texto, ...inundaciones.texto, ...subte.texto, informe.atribucion];
}
