import type { ReactNode } from 'react';

export interface HojaDelInformeProps {
  /** En un teléfono: ¿está abierta? En pantalla ancha no hay hoja y esto no cuenta. */
  abierta: boolean;
  onAlternar: () => void;
  children: ReactNode;
}

/**
 * El contenedor del informe. En pantalla ancha es una columna a la izquierda (con su propio scroll); en un teléfono, una hoja que
 * se asoma desde abajo: cerrada deja ver el título y el resumen, y el asa de arriba la abre y la cierra.
 * Lo que queda tapado por la hoja cerrada tiene que sacarse también del orden de tabulación: quien lo hace es el contenido
 * (ver `ContenidoDelInforme`, que recibe `cerrada`).
 */
export function HojaDelInforme({ abierta, onAlternar, children }: HojaDelInformeProps) {
  return (
    <section
      id="informe"
      aria-label="Informe"
      className={`pointer-events-auto absolute inset-x-0 bottom-0 z-20 flex flex-col overflow-hidden rounded-t-panel bg-superficie shadow-flotante @container lg:static lg:col-start-1 lg:row-start-2 lg:h-auto lg:max-h-full lg:self-start lg:overflow-y-auto lg:rounded-panel ${
        abierta ? 'max-h-[82svh] overflow-y-auto' : 'h-[10.5rem]'
      }`}
    >
      <button
        type="button"
        aria-expanded={abierta}
        aria-controls="contenido-del-informe"
        onClick={onAlternar}
        className="sticky top-0 z-10 flex min-h-11 w-full shrink-0 items-center justify-center bg-superficie lg:hidden"
      >
        <span aria-hidden="true" className="h-1.5 w-10 rounded-full bg-borde-ui" />
        <span className="sr-only">{abierta ? 'Achicar el informe' : 'Ampliar el informe'}</span>
      </button>
      <div id="contenido-del-informe" className="flex flex-col gap-5 px-4 pb-5 pt-1 lg:p-4">
        {children}
      </div>
    </section>
  );
}
