import type { CodigoAdvertencia } from '@radiografia/dominio/contrato';

export interface ExplicacionDeAdvertencia {
  titulo: string;
  texto: string;
}

/**
 * Explicación de cada advertencia de la API, en lenguaje claro. Un test comprueba que cubra todo el catálogo:
 * si el dominio agrega una advertencia, la web no puede mostrarla sin explicarla.
 */
export const EXPLICACIONES: Record<CodigoAdvertencia, ExplicacionDeAdvertencia> = {
  UBICACION_APROXIMADA: {
    titulo: 'Ubicación aproximada',
    texto: 'Muchos hechos comparten el mismo punto en el mapa, así que la ubicación es aproximada y no sirve para hablar de una cuadra puntual.',
  },
  DATOS_2025_EN_REVISION: {
    titulo: 'Datos de 2025 en revisión',
    texto: 'La fuente oficial avisa que sus datos de 2025 están en revisión por errores.',
  },
  SIN_COMPARACION_ANUAL: {
    titulo: 'Sin comparación con otros años',
    texto: 'No se compara con años anteriores: la caída de 2024 a 2025 en robos y hurtos no tiene una explicación confirmada.',
  },
  DATO_2019: {
    titulo: 'Relevamiento de 2019',
    texto: 'El relevamiento de zonas que se anegan es de 2019. Muestra qué zonas se identificaron entonces, no el riesgo actual.',
  },
  RADIO_CORTADO_POR_LIMITE: {
    titulo: 'Radio cortado por el límite de la Ciudad',
    texto: 'Parte del radio queda fuera de la Ciudad, así que el conteo puede ser menor.',
  },
};
