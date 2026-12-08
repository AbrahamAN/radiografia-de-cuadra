import type { Fuente } from '@radiografia/dominio/contrato';
import { fechaLarga } from '../lib/formato';

/** Cada número tiene su fuente, su licencia y la fecha del dato más reciente. */
export function FuenteDelDato({ fuente }: { fuente: Fuente }) {
  return (
    <p className="m-0 text-xs text-atenuado">
      Fuente:{' '}
      <a href={fuente.url} target="_blank" rel="noopener noreferrer">
        {fuente.nombre}
      </a>
      . Licencia {fuente.licencia}. Dato más reciente: {fechaLarga(fuente.fechaDato)}.
    </p>
  );
}
