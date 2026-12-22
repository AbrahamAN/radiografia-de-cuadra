import type { Categoria } from '../lib/categorias';
import type { Preferencia } from '../lib/tema';

const base = { viewBox: '0 0 24 24', 'aria-hidden': true, focusable: false } as const;

export const IconoLupa = ({ className = 'h-5 w-5' }: { className?: string }) => (
  <svg {...base} className={className} fill="currentColor">
    <path d="M15.5 14h-.79l-.28-.27A6.47 6.47 0 0 0 16 9.5 6.5 6.5 0 1 0 9.5 16c1.61 0 3.09-.59 4.23-1.57l.27.28v.79l5 4.99L20.49 19l-4.99-5zm-6 0C7.01 14 5 11.99 5 9.5S7.01 5 9.5 5 14 7.01 14 9.5 11.99 14 9.5 14z" />
  </svg>
);

export const IconoMira = ({ className = 'h-5 w-5' }: { className?: string }) => (
  <svg {...base} className={className} fill="currentColor">
    <path d="M12 8c-2.21 0-4 1.79-4 4s1.79 4 4 4 4-1.79 4-4-1.79-4-4-4zm8.94 3A8.994 8.994 0 0 0 13 3.06V1h-2v2.06A8.994 8.994 0 0 0 3.06 11H1v2h2.06A8.994 8.994 0 0 0 11 20.94V23h2v-2.06A8.994 8.994 0 0 0 20.94 13H23v-2h-2.06zM12 19c-3.87 0-7-3.13-7-7s3.13-7 7-7 7 3.13 7 7-3.13 7-7 7z" />
  </svg>
);

export const IconoFlecha = ({ className = 'h-5 w-5' }: { className?: string }) => (
  <svg {...base} className={className} fill="currentColor">
    <path d="M7.41 8.59 12 13.17l4.59-4.58L18 10l-6 6-6-6z" />
  </svg>
);

/** El sol, la luna o la mitad y mitad ("automático"), según la preferencia de tema. */
export function IconoDeTema({ preferencia, className = 'h-5 w-5' }: { preferencia: Preferencia; className?: string }) {
  if (preferencia === 'claro') {
    return (
      <svg {...base} className={className} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
        <circle cx="12" cy="12" r="4" fill="currentColor" />
        <path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
      </svg>
    );
  }
  if (preferencia === 'oscuro') {
    return (
      <svg {...base} className={className} fill="currentColor">
        <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
      </svg>
    );
  }
  return (
    <svg {...base} className={className} fill="none" stroke="currentColor" strokeWidth="2">
      <circle cx="12" cy="12" r="9" />
      <path d="M12 3a9 9 0 0 1 0 18z" fill="currentColor" />
    </svg>
  );
}

/** El pictograma de una categoría sobre su círculo de color: lo mismo que se ve en el pin del mapa. */
export function IconoCategoria({ categoria, tamano = 'h-7 w-7' }: { categoria: Pick<Categoria, 'icono' | 'variable'>; tamano?: string }) {
  return (
    <span
      aria-hidden="true"
      className={`inline-flex ${tamano} shrink-0 items-center justify-center rounded-full text-sobre-cat`}
      style={{ background: `var(${categoria.variable})` }}
    >
      <svg viewBox="0 0 24 24" className="h-[62%] w-[62%]" fill="currentColor" focusable="false">
        <path d={categoria.icono} />
      </svg>
    </span>
  );
}

export const IconoExterno = ({ className = 'h-4 w-4' }: { className?: string }) => (
  <svg {...base} className={className} fill="currentColor">
    <path d="M19 19H5V5h7V3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14c1.1 0 2-.9 2-2v-7h-2v7zM14 3v2h3.59l-9.83 9.83 1.41 1.41L19 6.41V10h2V3h-7z" />
  </svg>
);
