import type { ButtonHTMLAttributes } from 'react';

type Variante = 'primario' | 'secundario' | 'texto';

const BASE =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-control px-4 py-2 text-base font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-60';

const VARIANTES: Record<Variante, string> = {
  primario: 'bg-acento text-sobre-acento hover:brightness-110',
  secundario: 'border border-borde-ui bg-superficie text-tinta hover:bg-hundido',
  texto: 'text-acento underline hover:bg-acento-suave',
};

export interface BotonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variante?: Variante;
}

/** Objetivo táctil de 44 px como mínimo. Borde de interfaz (3:1) en la variante secundaria. */
export function Boton({ variante = 'primario', className = '', type = 'button', ...resto }: BotonProps) {
  return <button type={type} className={`${BASE} ${VARIANTES[variante]} ${className}`} {...resto} />;
}
