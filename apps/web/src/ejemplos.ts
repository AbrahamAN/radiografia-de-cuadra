import datos from '@docs/ejemplos/direcciones.json';

export interface Ejemplo {
  direccion: string;
  muestra: string;
}

/** Seis direcciones verificadas con los datos reales (docs/ejemplos/direcciones.json). */
export const EJEMPLOS: readonly Ejemplo[] = datos.ejemplos.map(({ direccion, muestra }) => ({ direccion, muestra }));

export const ENLACE_AL_INFORME = (direccion: string, radio?: number): string => {
  const p = new URLSearchParams({ direccion });
  if (radio !== undefined) p.set('radio', String(radio));
  return `/informe?${p}`;
};
