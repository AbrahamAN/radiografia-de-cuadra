import { Link, useNavigate } from 'react-router-dom';
import { CampoDireccion } from '../componentes/CampoDireccion';
import { EJEMPLOS, ENLACE_AL_INFORME } from '../ejemplos';
import { NOMBRE_DEL_SITIO, usePantalla } from '../lib/use-pantalla';

export default function Portada() {
  const navegar = useNavigate();
  usePantalla(NOMBRE_DEL_SITIO);
  return (
    <main id="contenido" tabIndex={-1} className="mx-auto flex max-w-5xl flex-col gap-10 px-4 py-10 focus:outline-none">
      <section className="flex flex-col gap-4">
        <h1 className="m-0 text-4xl font-semibold tracking-tight text-tinta sm:text-5xl">Radiografía de la cuadra</h1>
        <p className="m-0 max-w-2xl text-lg text-atenuado">
          Antes de alquilar o comprar en la Ciudad de Buenos Aires, poné una dirección y mirá en un solo informe los delitos
          registrados, los reclamos por ruido, las zonas de anegamiento y el subte más cercano. Cada número trae su fuente y
          sus límites.
        </p>
        <p className="m-0 max-w-2xl text-base text-tinta">
          Son <strong>conteos de datos abiertos</strong>. No son una calificación de seguridad ni de la calidad de una zona.
        </p>
      </section>

      <section aria-labelledby="buscar" className="rounded-tarjeta border border-borde bg-superficie p-5 shadow-tarjeta">
        <h2 id="buscar" className="sr-only">
          Buscar una dirección
        </h2>
        <CampoDireccion onEnviar={(direccion) => navegar(ENLACE_AL_INFORME(direccion))} />
      </section>

      <section aria-labelledby="ejemplos" className="flex flex-col gap-4">
        <h2 id="ejemplos" className="m-0 text-xl font-semibold text-tinta">
          O probá con un ejemplo
        </h2>
        <ul className="m-0 grid list-none gap-3 p-0 sm:grid-cols-2 lg:grid-cols-3">
          {EJEMPLOS.map((e) => (
            <li key={e.direccion}>
              <Link
                to={ENLACE_AL_INFORME(e.direccion)}
                className="flex h-full min-h-11 flex-col gap-1 rounded-tarjeta border border-borde-ui bg-superficie p-4 text-tinta no-underline hover:bg-hundido"
              >
                <span className="font-semibold text-acento">{e.direccion}</span>
                <span className="text-sm text-atenuado">{e.muestra}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
