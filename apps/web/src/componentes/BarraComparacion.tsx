import type { Comparacion } from '@radiografia/dominio/contrato';
import { formatoNumero, formatoPorcentaje } from '../lib/formato';

export interface BarraComparacionProps {
  conteo: number;
  comparacion: Comparacion | null;
  /** Qué se cuenta, en plural: "hechos" o "reclamos". */
  unidad: 'hechos' | 'reclamos';
}

const aPct = (n: number): number => Math.min(100, Math.max(0, n));

/**
 * Compara esta zona con el resto de la Ciudad con el mismo radio.
 * Una barra fina de 0 a 100% de los puntos de la grilla, con un solo tono en tres pasos de claridad:
 * - lo más oscuro: la parte de la Ciudad con MENOS que esta zona;
 * - el paso medio: la que tiene lo MISMO (separada por 2 px del color de la superficie);
 * - la pista clara: la que tiene MÁS.
 * Una marca en el 50% indica la mediana. Nada se califica con color: las cifras están escritas debajo,
 * que es también la vista en texto para quien no distingue los tonos.
 */
export function BarraComparacion({ conteo, comparacion, unidad }: BarraComparacionProps) {
  if (!comparacion) {
    return <p className="m-0 text-sm text-atenuado">No hay comparación con la Ciudad para este radio.</p>;
  }
  const menos = aPct(comparacion.percentilMenor);
  const igual = aPct(comparacion.percentilIgual);
  const mas = aPct(100 - menos - igual);
  const resumen =
    conteo === 0
      ? `El ${formatoPorcentaje(igual)}% de la Ciudad también tiene 0 ${unidad}.`
      : `El ${formatoPorcentaje(menos)}% de la Ciudad tiene menos ${unidad}, el ${formatoPorcentaje(igual)}% lo mismo y el ${formatoPorcentaje(mas)}% más.`;

  return (
    <figure className="m-0 flex flex-col gap-3" aria-label={`Comparación con la Ciudad: ${resumen}`}>
      <div className="relative pb-5 pt-1">
        <div role="img" aria-label={resumen} className="relative h-3 w-full overflow-hidden rounded-[4px] bg-acento-suave">
          {menos > 0 && (
            <span className="absolute inset-y-0 left-0 rounded-r-[4px] bg-acento" style={{ width: `${menos}%` }} />
          )}
          {igual > 0 && (
            <span
              className="absolute inset-y-0 rounded-r-[4px] border-l-2 border-superficie bg-acento-medio"
              style={{ left: `${menos}%`, width: `${igual}%`, minWidth: '4px' }}
            />
          )}
        </div>
        <span aria-hidden="true" className="absolute left-1/2 top-0 h-5 w-0.5 -translate-x-1/2 bg-tinta" />
        <span className="absolute left-1/2 top-6 -translate-x-1/2 whitespace-nowrap text-xs text-atenuado">
          mediana: {formatoNumero(comparacion.medianaCiudad)}
        </span>
      </div>

      <ul className="m-0 flex list-none flex-col gap-1 p-0 text-sm">
        {conteo > 0 && <Fila tono="bg-acento" texto={`Menos ${unidad} que esta zona`} valor={`${formatoPorcentaje(menos)}%`} />}
        {igual > 0 && <Fila tono="bg-acento-medio" texto={conteo === 0 ? 'También tiene 0' : `Lo mismo`} valor={`${formatoPorcentaje(igual)}%`} />}
        {conteo > 0 && <Fila tono="bg-acento-suave" texto={`Más ${unidad} que esta zona`} valor={`${formatoPorcentaje(mas)}%`} />}
      </ul>
      <figcaption className="text-xs text-atenuado">
        Porcentaje de {formatoNumero(comparacion.puntosGrilla)} puntos repartidos por la Ciudad, con el mismo radio.
      </figcaption>
    </figure>
  );
}

function Fila({ tono, texto, valor }: { tono: string; texto: string; valor: string }) {
  return (
    <li className="flex items-center gap-2">
      <span aria-hidden="true" className={`inline-block h-3 w-3 shrink-0 rounded-[3px] border border-borde-ui ${tono}`} />
      <span className="text-tinta">{texto}</span>
      <span className="ml-auto font-semibold tabular-nums text-tinta">{valor}</span>
    </li>
  );
}
