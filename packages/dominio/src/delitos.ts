import { dentroDelLimiteConTolerancia, dentroDelRadio, limiteRectangular, type Limite } from './geo';
import { TIPOS_DELITO_POR_DEFECTO, type Delito, type Punto, type TipoDelito } from './tipos';

export interface DelitoValido {
  tipo: TipoDelito;
  punto: Punto;
}

export interface UniversoDelitos {
  validos: DelitoValido[];
  /** Filas del universo (tipos pedidos) antes de descartar. */
  filas: number;
  /** Filas con coordenada nula, en 0,0 o fuera del límite. */
  descartadas: number;
}

/** Ubicación utilizable de un delito, o null si la coordenada es nula, está en 0,0 o queda fuera de la Ciudad. */
export function ubicacionValida(d: Delito, limite: Limite = limiteRectangular()): Punto | null {
  if (d.lat === null || d.lon === null || (d.lat === 0 && d.lon === 0)) return null;
  const punto = { lat: d.lat, lon: d.lon };
  return dentroDelLimiteConTolerancia(punto, limite) ? punto : null;
}

/** Aplica el universo por tipo y descarta coordenadas inválidas (NULL, 0,0, fuera de CABA). */
export function prepararDelitos(
  delitos: Iterable<Delito>,
  tipos: readonly TipoDelito[] = TIPOS_DELITO_POR_DEFECTO,
  limite: Limite = limiteRectangular(),
): UniversoDelitos {
  const pedidos = new Set<TipoDelito>(tipos);
  const validos: DelitoValido[] = [];
  let filas = 0;
  let descartadas = 0;
  for (const d of delitos) {
    if (!pedidos.has(d.tipo)) continue;
    filas++;
    const punto = ubicacionValida(d, limite);
    if (!punto) {
      descartadas++;
      continue;
    }
    validos.push({ tipo: d.tipo, punto });
  }
  return { validos, filas, descartadas };
}

export interface ConteoDelitos {
  total: number;
  porTipo: Partial<Record<TipoDelito, number>>;
}

export function contarDelitos(validos: readonly DelitoValido[], centro: Punto, radioMetros: number): ConteoDelitos {
  const porTipo: Partial<Record<TipoDelito, number>> = {};
  let total = 0;
  for (const d of validos) {
    if (!dentroDelRadio(centro, d.punto, radioMetros)) continue;
    total++;
    porTipo[d.tipo] = (porTipo[d.tipo] ?? 0) + 1;
  }
  return { total, porTipo };
}

/** Porcentaje (0-100) de hechos que están en un punto exacto compartido con al menos otro hecho. */
export function porcentajeEnPuntosRepetidos(validos: readonly DelitoValido[]): number {
  if (validos.length === 0) return 0;
  const porPunto = new Map<string, number>();
  for (const d of validos) {
    const clave = `${d.punto.lat},${d.punto.lon}`;
    porPunto.set(clave, (porPunto.get(clave) ?? 0) + 1);
  }
  let enRepetidos = 0;
  for (const cantidad of porPunto.values()) if (cantidad > 1) enRepetidos += cantidad;
  return (enRepetidos / validos.length) * 100;
}
