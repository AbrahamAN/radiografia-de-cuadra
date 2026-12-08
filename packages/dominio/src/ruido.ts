import { planoALonLat } from './coordenadas';
import { dentroDelLimiteConTolerancia, dentroDelRadio, limiteRectangular, type Limite } from './geo';
import {
  CATEGORIAS_RUIDO,
  VENTANA_2025,
  type CategoriaRuido,
  type Punto,
  type Reclamo,
  type VentanaTemporal,
} from './tipos';

/** Minúsculas, sin acentos y sin caracteres de reemplazo del encoding roto. */
function normalizarTexto(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[�­]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Categoría de ruido de una prestación de SUACI, o null si no cuenta como ruido.
 * Quedan afuera las consultas RAC (trámite) y los ajustes de chapa metálica (obra en calle).
 * La comparación es por fragmentos porque los nombres cambian por año y el archivo trae el encoding roto.
 */
export function categoriaDePrestacion(prestacion: string): CategoriaRuido | null {
  const t = normalizarTexto(prestacion);
  if (t.includes('chapa met')) return null;
  if (t.includes('registro de actividades catalogadas')) return null;
  if (t === 'vibraciones') return 'vibraciones';
  if (!t.includes('ruidos molestos')) return null;
  if (t.includes('inactiva')) return 'ruido_general_historico';
  if (t.includes('no ejerzan')) return 'fuentes_fijas_no_comerciales_y_moviles';
  if (t.includes('ejerzan actividades')) return 'fuentes_fijas_comerciales';
  return null;
}

/** Arma un reclamo a partir de x,y planos de SUACI (2022-2026). */
export function reclamoDesdePlano(
  prestacion: string,
  fechaIngreso: string,
  x: number | null,
  y: number | null,
): Reclamo {
  const punto = x === null || y === null || !Number.isFinite(x) || !Number.isFinite(y) ? null : planoALonLat(x, y);
  return { prestacion, fechaIngreso, punto };
}

export interface ReclamoDeRuido {
  categoria: CategoriaRuido;
  fechaIngreso: string;
  punto: Punto;
}

export interface UniversoRuido {
  validos: ReclamoDeRuido[];
  /** Reclamos de ruido en la ventana, antes de descartar los que no tienen ubicación. */
  filas: number;
  sinUbicacion: number;
}

export function prepararRuido(
  reclamos: Iterable<Reclamo>,
  ventana: VentanaTemporal = VENTANA_2025,
  limite: Limite = limiteRectangular(),
): UniversoRuido {
  const validos: ReclamoDeRuido[] = [];
  let filas = 0;
  let sinUbicacion = 0;
  for (const r of reclamos) {
    // Solo la parte de la fecha (AAAA-MM-DD): si algún año trae la hora pegada, el último día no se pierde.
    const fecha = r.fechaIngreso.slice(0, 10);
    if (fecha < ventana.desde || fecha > ventana.hasta) continue;
    const categoria = categoriaDePrestacion(r.prestacion);
    if (!categoria) continue;
    filas++;
    if (!r.punto) {
      sinUbicacion++;
      continue;
    }
    if (!dentroDelLimiteConTolerancia(r.punto, limite)) continue;
    validos.push({ categoria, fechaIngreso: r.fechaIngreso, punto: r.punto });
  }
  return { validos, filas, sinUbicacion };
}

export interface ConteoRuido {
  total: number;
  porCategoria: Partial<Record<CategoriaRuido, number>>;
}

export function contarRuido(validos: readonly ReclamoDeRuido[], centro: Punto, radioMetros: number): ConteoRuido {
  const porCategoria: Partial<Record<CategoriaRuido, number>> = {};
  let total = 0;
  for (const r of validos) {
    if (!dentroDelRadio(centro, r.punto, radioMetros)) continue;
    total++;
    porCategoria[r.categoria] = (porCategoria[r.categoria] ?? 0) + 1;
  }
  return { total, porCategoria };
}

export { CATEGORIAS_RUIDO };
