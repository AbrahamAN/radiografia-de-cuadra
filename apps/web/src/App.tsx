import { Suspense, lazy } from 'react';
import { Link, Route, Routes } from 'react-router-dom';
import { PieDeAtribucion } from './componentes/PieDeAtribucion';
import { SelectorDeTema } from './componentes/SelectorDeTema';
import Portada from './paginas/Portada';

const Informe = lazy(() => import('./paginas/Informe'));
const SistemaDeDiseno = lazy(() => import('./paginas/SistemaDeDiseno'));

function NoEncontrada() {
  return (
    <main id="contenido" className="mx-auto flex max-w-5xl flex-col gap-4 px-4 py-16">
      <h1 className="m-0 text-3xl font-semibold text-tinta">No encontramos esa página</h1>
      <p className="m-0 text-base text-atenuado">Puede que el enlace esté mal escrito.</p>
      <Link to="/" className="font-semibold">
        Volver al buscador
      </Link>
    </main>
  );
}

export default function App() {
  return (
    <div className="flex min-h-screen flex-col">
      <a
        href="#contenido"
        className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-50 focus:rounded-control focus:bg-acento focus:px-4 focus:py-2 focus:text-sobre-acento"
      >
        Saltar al contenido
      </a>
      <header className="border-b border-borde bg-superficie">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-3">
          <Link to="/" className="inline-flex min-h-11 items-center gap-2 font-semibold text-tinta no-underline">
            <img src="/favicon.svg" alt="" width="24" height="24" />
            Radiografía de la cuadra
          </Link>
          <SelectorDeTema />
        </div>
      </header>
      <div className="flex-1">
        <Suspense fallback={<p role="status" className="mx-auto max-w-5xl px-4 py-10 text-atenuado">Cargando…</p>}>
          <Routes>
            <Route path="/" element={<Portada />} />
            <Route path="/informe" element={<Informe />} />
            <Route path="/sistema-de-diseno" element={<SistemaDeDiseno />} />
            <Route path="*" element={<NoEncontrada />} />
          </Routes>
        </Suspense>
      </div>
      <PieDeAtribucion />
    </div>
  );
}
