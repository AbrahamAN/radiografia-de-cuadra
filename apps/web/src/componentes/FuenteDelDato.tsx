import type { Fuente } from '@radiografia/dominio/contrato';
import { fechaLarga } from '../lib/formato';

/** Solo se enlazan direcciones http(s): lo que llegue de la API con otro esquema (por ejemplo javascript:) se muestra como texto. */
export function urlSegura(url: string): string | null {
  try {
    const u = new URL(url);
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.href : null;
  } catch {
    return null;
  }
}

/** Cada número tiene su fuente, su licencia y la fecha del dato más reciente. */
export function FuenteDelDato({ fuente }: { fuente: Fuente }) {
  const href = urlSegura(fuente.url);
  return (
    <p className="m-0 text-xs text-atenuado">
      Fuente:{' '}
      {href ? (
        <a href={href} target="_blank" rel="noopener noreferrer">
          {fuente.nombre}
        </a>
      ) : (
        fuente.nombre
      )}
      . Licencia {fuente.licencia}. Dato más reciente: {fechaLarga(fuente.fechaDato)}.
    </p>
  );
}
