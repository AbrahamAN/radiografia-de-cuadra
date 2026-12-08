import type { CodigoAdvertencia } from '@radiografia/dominio/contrato';
import { EXPLICACIONES } from '../lib/advertencias';

/** Una advertencia en lenguaje claro: ícono, título y explicación. El código de la API no se muestra. */
export function Advertencia({ codigo }: { codigo: CodigoAdvertencia }) {
  const { titulo, texto } = EXPLICACIONES[codigo];
  return (
    <li className="flex gap-2 rounded-control bg-hundido p-3 text-sm">
      <svg aria-hidden="true" viewBox="0 0 20 20" className="mt-0.5 h-4 w-4 shrink-0 fill-none stroke-acento" strokeWidth="1.8">
        <circle cx="10" cy="10" r="8" />
        <path d="M10 9v5M10 6.2v.1" strokeLinecap="round" />
      </svg>
      <span>
        <strong className="font-semibold text-tinta">{titulo}.</strong> <span className="text-atenuado">{texto}</span>
      </span>
    </li>
  );
}

export function ListaDeAdvertencias({ codigos }: { codigos: readonly CodigoAdvertencia[] }) {
  if (codigos.length === 0) return null;
  return (
    <ul className="m-0 flex list-none flex-col gap-2 p-0" aria-label="Límites de estos datos">
      {codigos.map((c) => (
        <Advertencia key={c} codigo={c} />
      ))}
    </ul>
  );
}
