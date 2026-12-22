import { Suspense, lazy, useEffect, useState } from 'react';
import { Boton } from './Boton';
import { LimiteDeErrores } from './LimiteDeErrores';
import type { MapaProps } from './Mapa';

// El mapa pesa unos 450 kB comprimidos: se descarga aparte, sin frenar el buscador ni el resto de la pantalla.
const Mapa = lazy(() => import('./Mapa'));

const caja = 'm-0 flex h-full min-h-72 flex-col items-center justify-center gap-3 bg-hundido p-4 text-center text-sm text-atenuado';

/**
 * Cuándo empezar a bajar el mapa: cuando la página terminó de cargar y el navegador está libre. Así sus ~450 kB y su trabajo
 * de arranque no compiten con el texto, el buscador y los estilos de la primera pantalla (que es lo que mide el LCP).
 * Sin `requestIdleCallback` (Safari, jsdom) se usa un `setTimeout`.
 */
function useCuandoEsteLibre(): boolean {
  const [libre, setLibre] = useState(false);
  useEffect(() => {
    let cancelado = false;
    const arrancar = (): void => {
      const ya = (): void => {
        if (!cancelado) setLibre(true);
      };
      if (typeof window.requestIdleCallback === 'function') window.requestIdleCallback(ya, { timeout: 2_000 });
      else setTimeout(ya, 0);
    };
    if (document.readyState === 'complete') arrancar();
    else window.addEventListener('load', arrancar, { once: true });
    return () => {
      cancelado = true;
      window.removeEventListener('load', arrancar);
    };
  }, []);
  return libre;
}

/**
 * El mapa es un extra: si no se puede descargar o dibujar, se puede buscar una dirección y el informe se entiende igual.
 * El límite de errores atrapa tanto la caída del chunk como un fallo de WebGL, en lugar de dejar la página en blanco.
 */
export function MapaCargable(props: MapaProps) {
  const libre = useCuandoEsteLibre();
  const ubicacion = props.punto ? ` El lugar está en ${props.punto.lat.toFixed(5)}, ${props.punto.lon.toFixed(5)}.` : '';
  return (
    <LimiteDeErrores
      alternativa={(reintentar) => (
        <div role="status" className={caja}>
          <p className="m-0">
            No pudimos cargar el mapa. Podés buscar una dirección igual.{ubicacion} {props.descripcion}
          </p>
          <Boton variante="secundario" onClick={reintentar}>
            Reintentar el mapa
          </Boton>
        </div>
      )}
    >
      <Suspense fallback={<Cargando ubicacion={ubicacion} />}>
        {libre ? <Mapa {...props} /> : <Cargando ubicacion={ubicacion} />}
      </Suspense>
    </LimiteDeErrores>
  );
}

/** Ocupa el mismo lugar que el mapa: si fuera más chico, la página se correría al aparecer. */
function Cargando({ ubicacion }: { ubicacion: string }) {
  return (
    <p role="status" className={caja}>
      Cargando el mapa…{ubicacion}
    </p>
  );
}
