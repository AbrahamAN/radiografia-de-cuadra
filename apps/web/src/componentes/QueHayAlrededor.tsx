import { useId } from 'react';
import { CATEGORIAS, type IdCategoria } from '../lib/categorias';
import { formatoNumero } from '../lib/formato';
import { contarPorCategoria, type Lugar } from '../lib/lugares';
import { IconoCategoria, IconoFlecha } from './Iconos';

export const LUGARES_POR_CATEGORIA_VISIBLES = 6;

export interface QueHayAlrededorProps {
  /** `null`: todavía no se sabe (el mapa está muy alejado o recién carga). */
  lugares: readonly Lugar[] | null;
  radioMetros: number;
  abierta: IdCategoria | null;
  onAbrir: (id: IdCategoria | null) => void;
  enfocado: Lugar | null;
  onEnfocar: (lugar: Lugar) => void;
}

const metros = (n: number): string => `${formatoNumero(Math.round(n))} m`;

/**
 * Lo que hay alrededor del lugar elegido: una fila por categoría con cuántos hay y a cuánto está el más cercano; al abrirla,
 * los más cercanos con su nombre. Tocar uno lo marca en el mapa. Los datos son de OpenStreetMap y la sección lo dice.
 */
export function QueHayAlrededor({ lugares, radioMetros, abierta, onAbrir, enfocado, onEnfocar }: QueHayAlrededorProps) {
  const idTitulo = useId();
  const cuenta = lugares ? contarPorCategoria(lugares) : {};
  const conResultados = CATEGORIAS.filter((c) => (cuenta[c.id] ?? 0) > 0);
  const sinResultados = CATEGORIAS.filter((c) => (cuenta[c.id] ?? 0) === 0);

  return (
    <section aria-labelledby={idTitulo} className="flex flex-col gap-3 rounded-tarjeta border border-borde bg-superficie p-4 shadow-tarjeta">
      <h2 id={idTitulo} className="m-0 text-lg font-semibold text-tinta">
        Qué hay a menos de {radioMetros} m
      </h2>

      {lugares === null && (
        <p role="status" className="m-0 text-sm text-atenuado">
          Acercá el mapa para ver los comercios y servicios de la zona: más lejos, el mapa no los trae todos.
        </p>
      )}

      {lugares !== null && conResultados.length === 0 && (
        <p className="m-0 text-sm text-atenuado">No hay comercios ni servicios cargados en el mapa a esta distancia.</p>
      )}

      {conResultados.length > 0 && (
        <ul className="m-0 flex list-none flex-col gap-1 p-0">
          {conResultados.map((c) => {
            const delaCategoria = lugares!.filter((l) => l.categoria === c.id);
            const estaAbierta = abierta === c.id;
            const idLista = `${idTitulo}-${c.id}`;
            return (
              <li key={c.id} className="flex flex-col">
                <button
                  type="button"
                  aria-expanded={estaAbierta}
                  aria-controls={idLista}
                  onClick={() => onAbrir(estaAbierta ? null : c.id)}
                  className="flex min-h-11 w-full items-center gap-3 rounded-control px-1 py-1.5 text-left text-tinta hover:bg-hundido"
                >
                  <IconoCategoria categoria={c} />
                  <span className="flex flex-1 flex-col leading-tight">
                    <span className="font-semibold">
                      {c.nombre} <span className="font-normal text-atenuado">· {formatoNumero(delaCategoria.length)}</span>
                    </span>
                    <span className="text-sm text-atenuado">El más cercano, a {metros(delaCategoria[0]!.distanciaMetros)}</span>
                  </span>
                  <IconoFlecha className={`h-5 w-5 shrink-0 text-atenuado transition-transform ${estaAbierta ? 'rotate-180' : ''}`} />
                </button>
                {estaAbierta && (
                  <ul id={idLista} className="m-0 mb-2 ml-10 flex list-none flex-col gap-0.5 border-l border-borde p-0 pl-3">
                    {delaCategoria.slice(0, LUGARES_POR_CATEGORIA_VISIBLES).map((l) => (
                      <li key={l.id}>
                        <button
                          type="button"
                          aria-pressed={enfocado?.id === l.id}
                          onClick={() => onEnfocar(l)}
                          className={`flex min-h-11 w-full items-center justify-between gap-3 rounded-control px-2 text-left text-sm ${
                            enfocado?.id === l.id ? 'bg-acento-suave font-semibold' : 'hover:bg-hundido'
                          }`}
                        >
                          <span className="text-tinta">{l.nombre ?? `${c.singular} sin nombre cargado`}</span>
                          <span className="shrink-0 tabular-nums text-atenuado">{metros(l.distanciaMetros)}</span>
                        </button>
                      </li>
                    ))}
                    {delaCategoria.length > LUGARES_POR_CATEGORIA_VISIBLES && (
                      <li className="px-2 py-1 text-sm text-atenuado">
                        y {formatoNumero(delaCategoria.length - LUGARES_POR_CATEGORIA_VISIBLES)} más, en el mapa
                      </li>
                    )}
                  </ul>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {lugares !== null && conResultados.length > 0 && sinResultados.length > 0 && (
        <p className="m-0 text-sm text-atenuado">Sin resultados: {sinResultados.map((c) => c.nombre.toLowerCase()).join(', ')}.</p>
      )}

      <p className="m-0 text-xs text-atenuado">
        Comercios y servicios de{' '}
        <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">
          OpenStreetMap
        </a>
        , un mapa colaborativo: puede faltar alguno o estar desactualizado. No son datos oficiales ni un listado completo.
      </p>
    </section>
  );
}
