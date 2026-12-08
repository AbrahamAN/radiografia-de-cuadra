import { Suspense, lazy } from 'react';
import { Boton } from './Boton';
import { LimiteDeErrores } from './LimiteDeErrores';
import type { MapaProps } from './Mapa';

// El mapa pesa unos 450 kB comprimidos: solo se descarga al abrir un informe.
const Mapa = lazy(() => import('./Mapa'));

const caja = 'm-0 flex min-h-40 flex-col items-center justify-center gap-3 rounded-tarjeta border border-borde bg-hundido p-4 text-center text-sm text-atenuado';

/**
 * El mapa es un extra: si no se puede descargar o dibujar, el informe se entiende igual. El límite de errores
 * atrapa tanto la caída del chunk como un fallo de WebGL, en lugar de dejar la página en blanco.
 */
export function MapaCargable(props: MapaProps) {
  const ubicacion = `${props.centro.lat.toFixed(5)}, ${props.centro.lon.toFixed(5)}`;
  return (
    <LimiteDeErrores
      alternativa={(reintentar) => (
        <div role="status" className={caja}>
          <p className="m-0">
            No pudimos cargar el mapa. La dirección está en {ubicacion}. {props.descripcion}
          </p>
          <Boton variante="secundario" onClick={reintentar}>
            Reintentar el mapa
          </Boton>
        </div>
      )}
    >
      <Suspense
        fallback={
          // Misma altura que el mapa (h-80): si el recuadro de carga fuera más bajo, la página se correría al aparecer el mapa.
          <p role="status" className={`${caja} h-80`}>
            Cargando el mapa… La dirección está en {ubicacion}.
          </p>
        }
      >
        <Mapa {...props} />
      </Suspense>
    </LimiteDeErrores>
  );
}
