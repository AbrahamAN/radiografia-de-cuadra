import { NOMBRE_DEL_SITIO } from '../lib/use-pantalla';
import { CampoDireccion } from './CampoDireccion';
import { IconoMira } from './Iconos';
import { SelectorDeTema } from './SelectorDeTema';

export interface BuscadorFlotanteProps {
  /** Hay un informe en pantalla: la marca deja de ser el título principal (lo pasa a ser el lugar). */
  hayInforme: boolean;
  /** La dirección de la URL, para que el campo la siga (atrás, un ejemplo, un enlace). */
  direccion: string;
  aviso: string | null;
  /** `false` hasta que el mapa dice qué está mostrando: sin eso no hay "centro" para elegir. */
  puedeElegirElCentro: boolean;
  onBuscar: (direccion: string) => void;
  onElegirElCentro: () => void;
}

/** La tarjeta de arriba a la izquierda: la marca, el tema, el campo de dirección y la alternativa a tocar el mapa. */
export function BuscadorFlotante({ hayInforme, direccion, aviso, puedeElegirElCentro, onBuscar, onElegirElCentro }: BuscadorFlotanteProps) {
  return (
    <section
      aria-labelledby="buscar"
      className="pointer-events-auto flex flex-col gap-2 rounded-panel bg-superficie p-3 shadow-flotante lg:col-start-1 lg:row-start-1"
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2">
          <img src="/favicon.svg" alt="" width="28" height="28" className="shrink-0" />
          {hayInforme ? (
            <p id="buscar" className="m-0 truncate text-base font-semibold text-tinta">
              {NOMBRE_DEL_SITIO}
            </p>
          ) : (
            <h1 id="buscar" className="m-0 truncate text-lg font-semibold tracking-tight text-tinta">
              {NOMBRE_DEL_SITIO}
            </h1>
          )}
        </div>
        <SelectorDeTema compacto />
      </div>
      <CampoDireccion valorInicial={direccion} onEnviar={onBuscar} />
      {aviso && (
        <p role="status" className="m-0 rounded-control border border-borde-ui bg-hundido px-3 py-2 text-sm text-tinta">
          {aviso}
        </p>
      )}
      <button
        type="button"
        disabled={!puedeElegirElCentro}
        onClick={onElegirElCentro}
        className="inline-flex min-h-11 items-center gap-2 self-start rounded-full px-3 text-sm font-semibold text-acento hover:bg-acento-suave disabled:opacity-60"
      >
        <IconoMira />
        Elegir el centro del mapa
      </button>
    </section>
  );
}
