import { Suspense, lazy } from 'react';
import type { MapaProps } from './Mapa';

// El mapa pesa unos 450 kB comprimidos: solo se descarga al abrir un informe.
const Mapa = lazy(() => import('./Mapa'));

export function MapaCargable(props: MapaProps) {
  return (
    <Suspense
      fallback={
        <p
          role="status"
          className="m-0 flex h-80 items-center justify-center rounded-tarjeta border border-borde bg-hundido p-4 text-center text-sm text-atenuado"
        >
          Cargando el mapa… La dirección está en {props.centro.lat.toFixed(5)}, {props.centro.lon.toFixed(5)}.
        </p>
      }
    >
      <Mapa {...props} />
    </Suspense>
  );
}
