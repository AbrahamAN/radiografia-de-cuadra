import { distanciaAPoligonoMetros } from './geo';
import type { ClasificacionAnegamiento, Punto, SectorAnegamiento } from './tipos';

export interface ResultadoInundaciones {
  dentroDeSector: boolean;
  /** Clasificación del sector que contiene la dirección, o del más cercano si queda afuera. */
  clasif: ClasificacionAnegamiento | null;
  /** 0 si la dirección está adentro. null si no hay sectores cargados. */
  distanciaASectorMetros: number | null;
}

export function evaluarInundaciones(punto: Punto, sectores: readonly SectorAnegamiento[]): ResultadoInundaciones {
  let mejor: { distancia: number; clasif: ClasificacionAnegamiento } | null = null;
  for (const sector of sectores) {
    for (const poligono of sector.poligonos) {
      const distancia = distanciaAPoligonoMetros(punto, poligono);
      if (mejor === null || distancia < mejor.distancia) mejor = { distancia, clasif: sector.clasif };
    }
  }
  if (!mejor) return { dentroDeSector: false, clasif: null, distanciaASectorMetros: null };
  return { dentroDeSector: mejor.distancia === 0, clasif: mejor.clasif, distanciaASectorMetros: mejor.distancia };
}
