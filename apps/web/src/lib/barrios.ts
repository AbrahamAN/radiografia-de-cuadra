import type { Punto } from '@radiografia/dominio/contrato';
import { puntoEnPoligonos } from './geo';

/** Un barrio de BA Data (CC-BY-2.5-AR), con su contorno simplificado: sirve para ubicar un lugar, no para medir. */
export interface Barrio {
  nombre: string;
  comuna: number;
  /** Anillo exterior, [lon, lat]. */
  poligono: number[][];
}

/** BA Data escribe los nombres sin tildes y con abreviaturas: así se muestran a las personas. */
const NOMBRES_VISIBLES: Readonly<Record<string, string>> = {
  Agronomia: 'Agronomía',
  Constitucion: 'Constitución',
  Nuñez: 'Núñez',
  'San Cristobal': 'San Cristóbal',
  'San Nicolas': 'San Nicolás',
  'Velez Sarsfield': 'Vélez Sarsfield',
  'Villa Del Parque': 'Villa del Parque',
  'Villa Gral. Mitre': 'Villa General Mitre',
  'Villa Ortuzar': 'Villa Ortúzar',
  'Villa Pueyrredon': 'Villa Pueyrredón',
};

export const nombreVisible = (nombre: string): string => (Object.hasOwn(NOMBRES_VISIBLES, nombre) ? NOMBRES_VISIBLES[nombre]! : nombre);

/**
 * El barrio donde cae un punto, o `null` si no cae en ninguno (el río, un punto sobre el límite de la Ciudad).
 * Los contornos están simplificados a ~9 m: un punto a menos de eso del borde entre dos barrios puede caer en el vecino.
 */
export function barrioDe(punto: Punto, barrios: readonly Barrio[]): Barrio | null {
  return barrios.find((b) => puntoEnPoligonos(punto, [[b.poligono]])) ?? null;
}
