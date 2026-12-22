import { CATEGORIAS, type IdCategoria } from '../lib/categorias';
import { formatoNumero } from '../lib/formato';
import { IconoCategoria } from './Iconos';

export interface ChipsDeCategoriasProps {
  activas: readonly IdCategoria[];
  onAlternar: (id: IdCategoria) => void;
  /** Cuántos hay de cada una en el radio, si ya se sabe. */
  cuenta?: Partial<Record<IdCategoria, number>> | null;
}

/**
 * Qué comercios y servicios se ven en el mapa: una fila de botones que se prenden y se apagan, como los filtros de los mapas
 * de uso diario. Cada uno es un botón con `aria-pressed`; la cuenta, cuando se conoce, es parte de su nombre.
 */
export function ChipsDeCategorias({ activas, onAlternar, cuenta }: ChipsDeCategoriasProps) {
  return (
    <div role="group" aria-label="Qué mostrar en el mapa" className="relative flex gap-2 overflow-x-auto px-3 pb-2 pt-1 [scrollbar-width:none] lg:px-0">
      {CATEGORIAS.map((c) => {
        const prendida = activas.includes(c.id);
        const n = cuenta?.[c.id];
        return (
          <button
            key={c.id}
            type="button"
            aria-pressed={prendida}
            onClick={() => onAlternar(c.id)}
            className={`inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full border py-1 pl-1.5 pr-3.5 text-sm font-semibold shadow-flotante ${
              // Sin transición de color ni fondo de "hover": un chip recién apagado, con el mouse todavía encima, no pasa por un
              // gris ni se pinta de beige sobre el mapa; el único cambio al apuntarlo es el borde.
              prendida ? 'border-acento bg-acento-suave text-tinta' : 'border-borde bg-superficie text-tinta hover:border-acento'
            }`}
          >
            <IconoCategoria categoria={c} />
            <span>{c.nombre}</span>
            {n !== undefined && (
              <span className="font-normal text-atenuado">
                <span className="sr-only">, </span>
                {formatoNumero(n)}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
