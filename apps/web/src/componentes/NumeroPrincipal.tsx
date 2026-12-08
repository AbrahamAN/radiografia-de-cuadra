import { formatoNumero } from '../lib/formato';

export interface NumeroPrincipalProps {
  /** Qué se cuenta, en minúscula y sin dos puntos: "hechos registrados". */
  etiqueta: string;
  valor: number;
  /** Unidad pegada a la cifra, por ejemplo "m". */
  unidad?: string;
  /** Texto corto debajo: "dentro de 300 m". */
  contexto?: string;
}

/**
 * La cifra que encabeza cada tarjeta: 48 px, misma tipografía que el resto, números proporcionales
 * (los tabulares son para columnas que se alinean, no para una cifra suelta).
 */
export function NumeroPrincipal({ etiqueta, valor, unidad, contexto }: NumeroPrincipalProps) {
  return (
    <p className="m-0 flex flex-col">
      <span className="text-5xl font-semibold leading-none tracking-tight text-tinta">
        {formatoNumero(valor)}
        {unidad ? <span className="ml-1 text-2xl font-medium text-atenuado">{unidad}</span> : null}
      </span>
      <span className="mt-1 text-base text-atenuado">
        {etiqueta}
        {contexto ? ` · ${contexto}` : ''}
      </span>
    </p>
  );
}
