export type Banda = 'bajo' | 'medio' | 'alto';

export interface Comparacion {
  /** % de puntos de la grilla con conteo estrictamente menor. */
  percentilMenor: number;
  /** % de puntos de la grilla con conteo igual. */
  percentilIgual: number;
  medianaCiudad: number;
  puntosGrilla: number;
  /** null si el conteo es 0: ahí no se muestra banda, solo el % que también tiene 0. */
  banda: Banda | null;
}

const redondear1 = (n: number): number => Math.round(n * 10) / 10;

function mediana(valores: readonly number[]): number {
  const orden = [...valores].sort((a, b) => a - b);
  const medio = Math.floor(orden.length / 2);
  return orden.length % 2 === 1 ? orden[medio]! : (orden[medio - 1]! + orden[medio]!) / 2;
}

/** Compara el conteo de una dirección con los conteos de la grilla de la ciudad (mismo radio). */
export function compararConCiudad(conteo: number, conteosGrilla: readonly number[]): Comparacion | null {
  const n = conteosGrilla.length;
  if (n === 0) return null;
  let menores = 0;
  let iguales = 0;
  for (const c of conteosGrilla) {
    if (c < conteo) menores++;
    else if (c === conteo) iguales++;
  }
  const percentilMenor = redondear1((menores / n) * 100);
  const percentilIgual = redondear1((iguales / n) * 100);
  const banda: Banda | null = conteo === 0 ? null : percentilMenor <= 33 ? 'bajo' : percentilMenor <= 66 ? 'medio' : 'alto';
  return { percentilMenor, percentilIgual, medianaCiudad: mediana(conteosGrilla), puntosGrilla: n, banda };
}
