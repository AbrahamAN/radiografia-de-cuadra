import { Link } from 'react-router-dom';

const URL_API = (import.meta.env['VITE_API_URL'] as string | undefined) ?? '';

export function PieDeAtribucion() {
  return (
    <footer className="mt-12 border-t border-borde bg-hundido">
      <div className="mx-auto flex max-w-5xl flex-col gap-3 px-4 py-8 text-sm text-atenuado">
        <p className="m-0">
          Datos abiertos del Gobierno de la Ciudad de Buenos Aires (
          <a href="https://data.buenosaires.gob.ar" target="_blank" rel="noopener noreferrer">
            BA Data
          </a>
          ), con licencias CC-BY indicadas en cada indicador. Las direcciones las ubica el normalizador de{' '}
          <a href="https://servicios.usig.buenosaires.gob.ar/normalizar/" target="_blank" rel="noopener noreferrer">
            USIG
          </a>
          . Mapa de{' '}
          <a href="https://openfreemap.org" target="_blank" rel="noopener noreferrer">
            OpenFreeMap
          </a>{' '}
          con datos de{' '}
          <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">
            OpenStreetMap
          </a>
          .
        </p>
        <p className="m-0">
          Son conteos de datos abiertos, no una calificación de seguridad ni de la calidad de una zona.
        </p>
        <nav aria-label="Más información" className="flex flex-wrap gap-x-5 gap-y-1">
          <Link to="/sistema-de-diseno">Sistema de diseño</Link>
          <a href={`${URL_API}/docs`} target="_blank" rel="noopener noreferrer">
            Documentación de la API
          </a>
        </nav>
      </div>
    </footer>
  );
}
