export const ESPERA_POR_DEFECTO_S = 60;

/** Lee el encabezado Retry-After (segundos). Si falta o no es un entero positivo, usa la ventana de la API: 60 s. */
export function leerRetryAfter(valor: string | null | undefined, porDefecto = ESPERA_POR_DEFECTO_S): number {
  if (valor === null || valor === undefined) return porDefecto;
  const t = valor.trim();
  if (!/^\d{1,5}$/.test(t)) return porDefecto;
  const n = Number(t);
  return n > 0 ? n : porDefecto;
}

/**
 * Segundos que faltan hasta un instante límite. Se calcula contra el reloj y no restando de a uno:
 * en una pestaña en segundo plano el intervalo se atrasa y la cuenta quedaría desfasada.
 */
export function segundosHasta(limiteMs: number, ahoraMs: number): number {
  return Math.max(0, Math.ceil((limiteMs - ahoraMs) / 1000));
}
