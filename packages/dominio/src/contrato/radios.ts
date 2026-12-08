export const RADIO_POR_DEFECTO_M = 300;
export const RADIO_MINIMO_M = 150;
export const RADIO_MAXIMO_M = 500;
export const RADIO_PASO_M = 50;

/** Radios permitidos: 150, 200, ... 500. La grilla del percentil se precalcula para cada uno. */
export const RADIOS_PERMITIDOS_M: readonly number[] = Array.from(
  { length: (RADIO_MAXIMO_M - RADIO_MINIMO_M) / RADIO_PASO_M + 1 },
  (_, i) => RADIO_MINIMO_M + i * RADIO_PASO_M,
);
