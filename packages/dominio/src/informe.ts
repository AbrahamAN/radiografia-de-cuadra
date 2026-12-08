import { contarDelitos, type ConteoDelitos, type UniversoDelitos } from './delitos';
import { ErrorDominio, type CodigoAdvertencia } from './errores';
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
  limite: {
    nombre: 'Comunas (límite de la Ciudad)',
    url: 'https://data.buenosaires.gob.ar/dataset/comunas',
    licencia: 'CC-BY-2.5-AR',
    fechaDato: '2026-11-25',
  },
} as const satisfies Record<string, Fuente>;

export const ATRIBUCION = 'Datos: Gobierno de la Ciudad de Buenos Aires, BA Data. Licencias CC-BY indicadas por fuente.';

/** Conteos de la grilla de la ciudad, calculados con el mismo radio que el informe. */
export interface GrillaCiudad {
  radioMetros: number;
  delitos: readonly number[];
  ruido: readonly number[];
}

/** Datos de toda la ciudad en memoria: referencia del comportamiento esperado de cualquier adaptador. */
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
  /** Reloj inyectable para tests. */
  ahora?: Date;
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
  generadoEn: string;
  indicadores: {
    delitos: IndicadorDelitos;
    ruido: IndicadorRuido;
    inundaciones: IndicadorInundaciones;
    subte: IndicadorSubte;
  };
  advertencias: CodigoAdvertencia[];
  atribucion: string;
}

/** Todo lo que el informe necesita ya calculado: lo producen los adaptadores. */
export interface PartesInforme {
  direccion: string;
  centro: Punto;
  radioMetros: number;
  ventana: VentanaTemporal;
  generadoEn: Date;
  delitos: { conteo: ConteoDelitos; universo: { filas: number; descartadas: number; validas: number } };
  ruido: { conteo: ConteoRuido; universo: { filas: number; sinUbicacion: number } };
  inundaciones: ResultadoInundaciones;
  estaciones: EstacionCercana[];
  circuloCompleto: boolean;
  /** Conteos por punto de la grilla con el mismo radio; vacíos si no hay grilla para ese radio. */
  grilla: { delitos: readonly number[]; ruido: readonly number[] };
}

const formatoPct = (n: number): string => n.toLocaleString('es-AR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const formatoNum = (n: number): string => n.toLocaleString('es-AR');

function textoComparacion(conteo: number, c: Comparacion | null, sustantivo: 'hechos' | 'reclamos'): string[] {
  if (!c) return [];
  if (conteo === 0) {
    return [`0 ${sustantivo}; el ${formatoPct(c.percentilIgual)}% de la ciudad también tiene 0 en este radio.`];
  }
  const igual = c.percentilIgual > 0 ? `; el ${formatoPct(c.percentilIgual)}% tiene lo mismo` : '';
  return [
    `El ${formatoPct(c.percentilMenor)}% de la ciudad tiene menos ${sustantivo} que esta zona${igual} (mediana de la ciudad: ${formatoNum(c.medianaCiudad)}, sobre ${formatoNum(c.puntosGrilla)} puntos).`,
  ];
}

export function validarRadio(radioMetros: number): void {
  if (!RADIOS_PERMITIDOS_M.includes(radioMetros)) {
    throw new ErrorDominio('RADIO_INVALIDO', `El radio tiene que ser uno de: ${RADIOS_PERMITIDOS_M.join(', ')} metros.`);
  }
}

/** Arma el informe y sus textos a partir de conteos ya calculados. Es pura y no depende del adaptador. */
export function armarInforme(p: PartesInforme): Informe {
  const advertenciasGlobales: CodigoAdvertencia[] = p.circuloCompleto ? [] : ['RADIO_CORTADO_POR_LIMITE'];
  const textoBorde = p.circuloCompleto ? [] : ['Parte del radio queda fuera de la Ciudad; el conteo puede ser menor.'];
  const radio = p.radioMetros;

  const comparacionDelitos = compararConCiudad(p.delitos.conteo.total, p.grilla.delitos);
  const delitos: IndicadorDelitos = {
    conteo: p.delitos.conteo,
    universo: p.delitos.universo,
    comparacion: comparacionDelitos,
    texto: [
      `Hechos registrados en el Mapa del Delito dentro de ${radio} m: ${formatoNum(p.delitos.conteo.total)} (ubicación aproximada, datos 2025 preliminares).`,
      ...textoComparacion(p.delitos.conteo.total, comparacionDelitos, 'hechos'),
      ...textoBorde,
    ],
    advertencias: ['UBICACION_APROXIMADA', 'DATOS_2025_EN_REVISION', 'SIN_COMPARACION_ANUAL'],
    fuente: FUENTES.delitos,
  };

  const comparacionRuido = compararConCiudad(p.ruido.conteo.total, p.grilla.ruido);
  const ruido: IndicadorRuido = {
    conteo: p.ruido.conteo,
    universo: p.ruido.universo,
    comparacion: comparacionRuido,
    texto: [
      `Reclamos de ruido y vibraciones al sistema de atención ciudadana dentro de ${radio} m durante 2025: ${formatoNum(p.ruido.conteo.total)}. Refleja cuánto se reclama, no cuánto ruido hay.`,
      ...textoComparacion(p.ruido.conteo.total, comparacionRuido, 'reclamos'),
      ...textoBorde,
    ],
    advertencias: ['SIN_COMPARACION_ANUAL'],
    fuente: FUENTES.ruido,
  };

  const resultado = p.inundaciones;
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

  const subte: IndicadorSubte = {
    estaciones: p.estaciones,
    texto: p.estaciones.map(
      (e) =>
        `Estación más cercana: ${e.nombre} (línea ${e.linea}), a ${formatoNum(Math.round(e.distanciaMetros))} m en línea recta (según archivo de 2022-11).`,
    ),
    advertencias: [],
    fuente: FUENTES.subte,
  };

  return {
    direccion: p.direccion,
    centro: p.centro,
    radioMetros: radio,
    ventana: p.ventana,
    generadoEn: p.generadoEn.toISOString(),
    indicadores: { delitos, ruido, inundaciones, subte },
    advertencias: advertenciasGlobales,
    atribucion: ATRIBUCION,
  };
}

/** Versión en memoria y síncrona: calcula todo con las funciones puras del dominio. */
export function generarInforme(entrada: EntradaInforme): Informe {
  const radio = entrada.radioMetros ?? RADIO_POR_DEFECTO_M;
  validarRadio(radio);
  const { centro, datos } = entrada;
  const mismaGrilla = datos.grilla.radioMetros === radio;
  return armarInforme({
    direccion: entrada.direccion,
    centro,
    radioMetros: radio,
    ventana: entrada.ventana ?? VENTANA_2025,
    generadoEn: entrada.ahora ?? new Date(),
    delitos: {
      conteo: contarDelitos(datos.delitos.validos, centro, radio),
      universo: {
        filas: datos.delitos.filas,
        descartadas: datos.delitos.descartadas,
        validas: datos.delitos.validos.length,
      },
    },
    ruido: {
      conteo: contarRuido(datos.ruido.validos, centro, radio),
      universo: { filas: datos.ruido.filas, sinUbicacion: datos.ruido.sinUbicacion },
    },
    inundaciones: evaluarInundaciones(centro, datos.sectores),
    estaciones: estacionesMasCercanas(centro, datos.estaciones, 1),
    circuloCompleto: circuloCompleto(centro, radio, datos.limite),
    grilla: mismaGrilla ? datos.grilla : { delitos: [], ruido: [] },
  });
}

/** Todas las frases que el informe le muestra a la persona. */
export function textosDelInforme(informe: Informe): string[] {
  const { delitos, ruido, inundaciones, subte } = informe.indicadores;
  return [...delitos.texto, ...ruido.texto, ...inundaciones.texto, ...subte.texto, informe.atribucion];
}
