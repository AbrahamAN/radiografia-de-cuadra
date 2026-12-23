import type { Punto } from '@radiografia/dominio/contrato';

/** Qué se le pide a la API: el informe de una dirección, o el de un punto que la persona eligió en el mapa. */
export type Consulta = { tipo: 'direccion'; direccion: string } | { tipo: 'punto'; punto: Punto };

/** Identifica la consulta: dos consultas con la misma clave piden lo mismo (y comparten informe mientras se ven). */
export const claveDeConsulta = (consulta: Consulta): string =>
  consulta.tipo === 'punto' ? `punto:${consulta.punto.lat},${consulta.punto.lon}` : `direccion:${consulta.direccion}`;
