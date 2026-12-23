import type { Punto } from '@radiografia/dominio';

/** Qué se le pide a la API: el informe de una dirección (hay que ubicarla) o el de un punto que la persona eligió en el mapa. */
export type ConsultaDeInforme = { tipo: 'direccion'; direccion: string } | { tipo: 'punto'; punto: Punto };
