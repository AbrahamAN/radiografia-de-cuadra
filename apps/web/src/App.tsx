import { Suspense, lazy } from 'react';
import { Link, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { Boton } from './componentes/Boton';
import { LimiteDeErrores } from './componentes/LimiteDeErrores';
import { PieDeAtribucion } from './componentes/PieDeAtribucion';
import { SelectorDeTema } from './componentes/SelectorDeTema';
import { usePantalla } from './lib/use-pantalla';
import Explorador from './paginas/Explorador';

const SistemaDeDiseno = lazy(() => import('./paginas/SistemaDeDiseno'));

function NoEncontrada() {
  usePantalla('Página no encontrada');
  return (
    <main id="contenido" tabIndex={-1} className="mx-auto flex max-w-5xl flex-col gap-4 px-4 py-16 focus:outline-none">
      <h1 className="m-0 text-3xl font-semibold text-tinta">No encontramos esa página</h1>
      <p className="m-0 text-base text-atenuado">Puede que el enlace esté mal escrito.</p>
      <Link to="/" className="font-semibold">
        Volver al buscador
      </Link>
    </main>
  );
}

/** Los enlaces de antes (/informe?direccion=…) siguen andando: van a la pantalla única con los mismos parámetros. */
function DesdeInforme() {
  const { search } = useLocation();
  return <Navigate to={`/${search}`} replace />;
}

export default function App() {
  const enElMapa = useLocation().pathname === '/';
  return (
    <div className="flex min-h-screen flex-col">
      <a
        href="#contenido"
        className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-50 focus:rounded-control focus:bg-acento focus:px-4 focus:py-2 focus:text-sobre-acento"
      >
        Saltar al contenido
      </a>
      {/* En el mapa la marca vive en el buscador flotante: ahí no hay cabecera. */}
      {enElMapa ? null : (
      <header className="border-b border-borde bg-superficie">
        <div className="flex items-center justify-between gap-4 px-4 py-3">
          <Link to="/" className="inline-flex min-h-11 items-center gap-2 font-semibold text-tinta no-underline">
            <img src="/favicon.svg" alt="" width="24" height="24" />
            Radiografía de la cuadra
          </Link>
          <SelectorDeTema />
        </div>
      </header>
      )}
      <div className="flex-1">
        {/* Si falla la descarga de una pantalla (red mala, o un deploy nuevo que dejó sin archivo al hash viejo), no queda en blanco. */}
        <LimiteDeErrores
          alternativa={(reintentar) => (
            <main id="contenido" tabIndex={-1} className="mx-auto flex max-w-5xl flex-col items-start gap-4 px-4 py-16 focus:outline-none">
              <h1 className="m-0 text-3xl font-semibold text-tinta">No pudimos cargar esta pantalla</h1>
              <p className="m-0 text-base text-atenuado">Puede ser la conexión, o que la web se haya actualizado mientras la tenías abierta.</p>
              <div className="flex flex-wrap gap-3">
                <Boton onClick={reintentar}>Reintentar</Boton>
                <Boton variante="secundario" onClick={() => window.location.reload()}>
                  Recargar la página
                </Boton>
              </div>
            </main>
          )}
        >
          <Suspense fallback={<p role="status" className="mx-auto max-w-5xl px-4 py-10 text-atenuado">Cargando…</p>}>
            <Routes>
              <Route path="/" element={<Explorador />} />
              <Route path="/informe" element={<DesdeInforme />} />
              <Route path="/sistema-de-diseno" element={<SistemaDeDiseno />} />
              <Route path="*" element={<NoEncontrada />} />
            </Routes>
          </Suspense>
        </LimiteDeErrores>
      </div>
      <PieDeAtribucion />
    </div>
  );
}
