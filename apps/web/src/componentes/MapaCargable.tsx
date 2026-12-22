import { Suspense, lazy } from 'react';
import { Boton } from './Boton';
import { LimiteDeErrores } from './LimiteDeErrores';
import type { MapaProps } from './Mapa';

// El mapa pesa unos 450 kB comprimidos: se descarga aparte, sin frenar el buscador ni el resto de la pantalla.
const Mapa = lazy(() => import('./Mapa'));

const caja = 'm-0 flex h-full min-h-72 flex-col items-center justify-center gap-3 bg-hundido p-4 text-center text-sm text-atenuado';

/**
 * El mapa es un extra: si no se puede descargar o dibujar, se puede buscar una dirección y el informe se entiende igual.
 * El límite de errores atrapa tanto la caída del chunk como un fallo de WebGL, en lugar de dejar la página en blanco.
 */
export function MapaCargable(props: MapaProps) {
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
      <Suspense
        fallback={
          // Ocupa el mismo lugar que el mapa: si fuera más chico, la página se correría al aparecer.
          <p role="status" className={caja}>
            Cargando el mapa…{ubicacion}
          </p>
        }
      >
        <Mapa {...props} />
      </Suspense>
    </LimiteDeErrores>
  );
}
