export const CONSULTAS = Symbol('CONSULTAS');
export const GEOCODIFICADOR = Symbol('GEOCODIFICADOR');
export const CONFIGURACION = Symbol('CONFIGURACION');
export const REPOSITORIO_FUENTES = Symbol('REPOSITORIO_FUENTES');
export const COMPROBAR_BASE = Symbol('COMPROBAR_BASE');
export const RELOJ = Symbol('RELOJ');

export interface CargaDeFuente {
  fuente: string;
  filas: number | null;
  descartadas: number | null;
  cargadoEn: string;
}

/** Puerto: qué se cargó y cuándo. */
export interface RepositorioFuentes {
  ultimasCargas(): Promise<CargaDeFuente[]>;
}

export type ComprobarBase = () => Promise<boolean>;
