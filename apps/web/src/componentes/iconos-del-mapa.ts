import type { Categoria } from '../lib/categorias';

export const LADO_ICONO_PX = 64;
/** El pin se dibuja al doble de su tamaño en pantalla (32 px) para que se vea nítido en pantallas de alta densidad. */
export const DENSIDAD_ICONO = 2;

export interface ColoresDelPin {
  relleno: string;
  pictograma: string;
  /** El aro que separa el pin del mapa: el color de la superficie del tema. */
  aro: string;
}

/**
 * Dibuja el pin de una categoría (un círculo de color con su pictograma y un aro) para `map.addImage`.
 * Devuelve `null` si el navegador no puede dibujar en un canvas: sin pin se ve el mapa igual.
 */
export function dibujarPin(categoria: Pick<Categoria, 'icono'>, colores: ColoresDelPin): ImageData | null {
  const canvas = document.createElement('canvas');
  canvas.width = LADO_ICONO_PX;
  canvas.height = LADO_ICONO_PX;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const centro = LADO_ICONO_PX / 2;

  ctx.beginPath();
  ctx.arc(centro, centro, centro - 2, 0, Math.PI * 2);
  ctx.fillStyle = colores.aro;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(centro, centro, centro - 7, 0, Math.PI * 2);
  ctx.fillStyle = colores.relleno;
  ctx.fill();

  // Los pictogramas están en una grilla de 24 x 24: se centran y se escalan para que entren con aire dentro del círculo.
  const escala = (LADO_ICONO_PX * 0.5) / 24;
  ctx.save();
  ctx.translate(centro - 12 * escala, centro - 12 * escala);
  ctx.scale(escala, escala);
  ctx.fillStyle = colores.pictograma;
  ctx.fill(new Path2D(categoria.icono), 'nonzero');
  ctx.restore();

  return ctx.getImageData(0, 0, LADO_ICONO_PX, LADO_ICONO_PX);
}
