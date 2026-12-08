import { contarDelitos, type ConteoDelitos } from './delitos';
import { circuloCompleto } from './geo';
import { evaluarInundaciones, type ResultadoInundaciones } from './inundaciones';
import { RADIO_POR_DEFECTO_M } from './contrato/radios';
import { armarInforme, validarRadio, type DatosCiudad, type Informe } from './informe';
import { contarRuido, type ConteoRuido } from './ruido';
import { estacionesMasCercanas, type EstacionCercana } from './subte';
import { VENTANA_2025, type Punto, type VentanaTemporal } from './tipos';

export interface UniversoCiudad {
  delitos: { filas: number; descartadas: number; validas: number };
  ruido: { filas: number; sinUbicacion: number };
}

/**
 * Puerto: todo lo que el informe necesita saber de la ciudad.
 * Lo implementan el adaptador PostGIS (producción) y el de memoria (referencia).
 */
export interface ConsultasCiudad {
  universo(): Promise<UniversoCiudad>;
  contarDelitos(centro: Punto, radioMetros: number): Promise<ConteoDelitos>;
  contarRuido(centro: Punto, radioMetros: number): Promise<ConteoRuido>;
  evaluarInundaciones(centro: Punto): Promise<ResultadoInundaciones>;
  estacionesMasCercanas(centro: Punto, cantidad: number): Promise<EstacionCercana[]>;
  /** El círculo no cruza el borde de la Ciudad (distancia estrictamente mayor que el radio). */
  circuloCompleto(centro: Punto, radioMetros: number): Promise<boolean>;
  /** Conteos por punto de la grilla con círculo completo para ese radio. Vacío si no hay grilla. */
  conteosGrilla(radioMetros: number): Promise<{ delitos: readonly number[]; ruido: readonly number[] }>;
}

export interface EntradaConsultas {
  direccion: string;
  centro: Punto;
  radioMetros?: number;
  ventana?: VentanaTemporal;
  ahora?: Date;
}

export async function informeDesdeConsultas(consultas: ConsultasCiudad, entrada: EntradaConsultas): Promise<Informe> {
  const radio = entrada.radioMetros ?? RADIO_POR_DEFECTO_M;
  validarRadio(radio);
  const { centro } = entrada;
  const [universo, delitos, ruido, inundaciones, estaciones, completo, grilla] = await Promise.all([
    consultas.universo(),
    consultas.contarDelitos(centro, radio),
    consultas.contarRuido(centro, radio),
    consultas.evaluarInundaciones(centro),
    consultas.estacionesMasCercanas(centro, 1),
    consultas.circuloCompleto(centro, radio),
    consultas.conteosGrilla(radio),
  ]);
  return armarInforme({
    direccion: entrada.direccion,
    centro,
    radioMetros: radio,
    ventana: entrada.ventana ?? VENTANA_2025,
    generadoEn: entrada.ahora ?? new Date(),
    delitos: { conteo: delitos, universo: universo.delitos },
    ruido: { conteo: ruido, universo: universo.ruido },
    inundaciones,
    estaciones,
    circuloCompleto: completo,
    grilla,
  });
}

/** Adaptador de referencia: recorre los datos en memoria con las funciones puras del dominio. */
export function consultasEnMemoria(datos: DatosCiudad): ConsultasCiudad {
  return {
    universo: async () => ({
      delitos: { filas: datos.delitos.filas, descartadas: datos.delitos.descartadas, validas: datos.delitos.validos.length },
      ruido: { filas: datos.ruido.filas, sinUbicacion: datos.ruido.sinUbicacion },
    }),
    contarDelitos: async (centro, radio) => contarDelitos(datos.delitos.validos, centro, radio),
    contarRuido: async (centro, radio) => contarRuido(datos.ruido.validos, centro, radio),
    evaluarInundaciones: async (centro) => evaluarInundaciones(centro, datos.sectores),
    estacionesMasCercanas: async (centro, cantidad) => estacionesMasCercanas(centro, datos.estaciones, cantidad),
    circuloCompleto: async (centro, radio) => circuloCompleto(centro, radio, datos.limite),
    conteosGrilla: async (radio) => (datos.grilla.radioMetros === radio ? datos.grilla : { delitos: [], ruido: [] }),
  };
}
