import { useId } from 'react';
import { enlacesDeAlquiler } from '../lib/alquileres';
import { nombreVisible } from '../lib/barrios';
import { IconoExterno } from './Iconos';

export interface AlquileresEnLaZonaProps {
  /** El barrio del lugar elegido. `null`: no cae en ningún barrio y se manda a la búsqueda de toda la Ciudad. */
  barrio: string | null;
}

/**
 * Botones que abren la búsqueda de alquileres de cada portal en el barrio elegido. No mostramos avisos, precios ni cuántos hay:
 * eso se ve en el portal. Lo único que sale de la web es el nombre del barrio, en el enlace (no la ubicación exacta).
 */
export function AlquileresEnLaZona({ barrio }: AlquileresEnLaZonaProps) {
  const id = useId();
  // Los enlaces usan el nombre de BA Data; la persona ve el nombre bien escrito.
  const donde = barrio === null ? 'la Ciudad' : nombreVisible(barrio);
  return (
    <section aria-labelledby={id} className="flex flex-col gap-2">
      <h2 id={id} className="m-0 text-base font-semibold text-tinta">
        Alquileres en {donde}
      </h2>
      <ul className="m-0 flex list-none flex-wrap gap-2 p-0">
        {enlacesDeAlquiler(barrio).map((e) => (
          <li key={e.portal}>
            <a
              href={e.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-borde-ui bg-superficie px-3 text-sm font-semibold text-tinta no-underline hover:border-acento"
            >
              {e.nombre}
              <IconoExterno />
              <span className="sr-only">
                : alquileres en {donde} (se abre en otra pestaña)
              </span>
            </a>
          </li>
        ))}
      </ul>
      <p className="m-0 text-xs text-atenuado">Se abren en el sitio de cada portal. Acá no mostramos avisos ni precios; solo les pasamos el nombre del barrio.</p>
    </section>
  );
}
