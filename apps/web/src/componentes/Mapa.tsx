import 'maplibre-gl/dist/maplibre-gl.css';
import type { EstacionCercana, Punto } from '@radiografia/dominio/contrato';
import { LngLatBounds, Map as MapaGL, Marker, setWorkerUrl, type GeoJSONSource } from 'maplibre-gl';
import urlWorker from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import { useEffect, useRef, useState } from 'react';
import { circuloGeoJson, puntoA } from '../lib/geo';

/** Estilos de OpenFreeMap (sin clave ni cuenta). La atribución la trae el propio estilo: no se agrega otra. */
export const ESTILOS = {
  claro: 'https://tiles.openfreemap.org/styles/positron',
  oscuro: 'https://tiles.openfreemap.org/styles/dark',
} as const;

export interface MapaProps {
  centro: Punto;
  radioMetros: number;
  estacion?: EstacionCercana | undefined;
  tema: 'claro' | 'oscuro';
  /** Texto para lectores de pantalla. */
  descripcion: string;
}

function marcador(color: string, borde: string, forma: 'circulo' | 'cuadrado', rotulo: string): HTMLElement {
  const el = document.createElement('div');
  // role="img": un aria-label sobre un div sin rol está prohibido (axe: aria-prohibited-attr).
  el.setAttribute('role', 'img');
  el.setAttribute('aria-label', rotulo);
  el.title = rotulo;
  Object.assign(el.style, {
    width: '18px',
    height: '18px',
    background: color,
    border: `3px solid ${borde}`,
    borderRadius: forma === 'circulo' ? '50%' : '4px',
    boxShadow: '0 1px 3px rgb(0 0 0 / 0.4)',
  });
  return el;
}

const variable = (nombre: string): string => getComputedStyle(document.documentElement).getPropertyValue(nombre).trim();

function limitesDe(centro: Punto, radioMetros: number, estacion?: EstacionCercana): LngLatBounds {
  const norte = puntoA(centro, radioMetros, 0);
  const sur = puntoA(centro, radioMetros, 180);
  const este = puntoA(centro, radioMetros, 90);
  const oeste = puntoA(centro, radioMetros, 270);
  const limites = new LngLatBounds([oeste.lon, sur.lat], [este.lon, norte.lat]);
  if (estacion) limites.extend([estacion.punto.lon, estacion.punto.lat]);
  return limites;
}

/**
 * Mapa con la dirección, el círculo del radio y la estación de subte más cercana.
 * Se carga bajo demanda y es un extra: el informe se entiende sin él.
 * El mapa se crea una vez por dirección, estación y tema; cambiar el radio solo actualiza el círculo
 * (recrearlo destruiría el contexto WebGL y volvería a pedir el estilo).
 */
export default function Mapa({ centro, radioMetros, estacion, tema, descripcion }: MapaProps) {
  const contenedor = useRef<HTMLDivElement>(null);
  const mapaRef = useRef<MapaGL | null>(null);
  const cargado = useRef(false);
  const radioActual = useRef(radioMetros);
  const [fallo, setFallo] = useState(false);

  radioActual.current = radioMetros;
  const lat = estacion?.punto.lat;
  const lon = estacion?.punto.lon;

  useEffect(() => {
    if (!contenedor.current) return;
    setFallo(false);
    // El build de Vite no emite el worker de MapLibre junto al chunk: hay que decirle dónde está.
    setWorkerUrl(urlWorker);
    const acento = variable('--acento') || '#1d5a6b';
    const superficie = variable('--superficie') || '#ffffff';

    let mapa: MapaGL;
    try {
      mapa = new MapaGL({
        container: contenedor.current,
        style: ESTILOS[tema],
        center: [centro.lon, centro.lat],
        zoom: 15,
        cooperativeGestures: true,
      });
    } catch {
      setFallo(true); // sin WebGL
      return;
    }
    mapaRef.current = mapa;
    cargado.current = false;

    mapa.on('load', () => {
      cargado.current = true;
      mapa.addSource('radio', { type: 'geojson', data: circuloGeoJson(centro, radioActual.current) });
      mapa.addLayer({ id: 'radio-relleno', type: 'fill', source: 'radio', paint: { 'fill-color': acento, 'fill-opacity': 0.14 } });
      mapa.addLayer({ id: 'radio-borde', type: 'line', source: 'radio', paint: { 'line-color': acento, 'line-width': 2 } });
    });

    const marcadores: Marker[] = [
      new Marker({ element: marcador(acento, superficie, 'circulo', 'La dirección') }).setLngLat([centro.lon, centro.lat]).addTo(mapa),
    ];
    if (estacion && lat !== undefined && lon !== undefined) {
      marcadores.push(
        new Marker({ element: marcador(superficie, acento, 'cuadrado', `Estación ${estacion.nombre}, línea ${estacion.linea}`) })
          .setLngLat([lon, lat])
          .addTo(mapa),
      );
    }
    mapa.fitBounds(limitesDe(centro, radioActual.current, estacion), { padding: 40, duration: 0, maxZoom: 17 });

    mapa.on('error', (e) => {
      // Un tile que no llega no es un mapa roto: se ve un hueco y MapLibre lo reintenta. Solo cuenta el estilo base.
      const deTile = (e as { sourceId?: string }).sourceId !== undefined;
      if (!deTile && !mapa.isStyleLoaded()) setFallo(true);
    });

    return () => {
      marcadores.forEach((m) => m.remove());
      mapa.remove();
      mapaRef.current = null;
      cargado.current = false;
    };
    // El radio no está en las dependencias a propósito: lo maneja el efecto de abajo sin recrear el mapa.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [centro.lat, centro.lon, lat, lon, tema]);

  // Solo cambia el círculo y el encuadre.
  useEffect(() => {
    const mapa = mapaRef.current;
    if (!mapa || !cargado.current) return;
    (mapa.getSource('radio') as GeoJSONSource | undefined)?.setData(circuloGeoJson(centro, radioMetros));
    mapa.fitBounds(limitesDe(centro, radioMetros, estacion), { padding: 40, duration: 0, maxZoom: 17 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [radioMetros]);

  return (
    <>
      <div
        ref={contenedor}
        // Una región con nombre y no role="img": el mapa contiene controles (el lienzo, la atribución) y marcadores con nombre.
        role="region"
        aria-label={descripcion}
        hidden={fallo}
        className="h-80 w-full overflow-hidden rounded-tarjeta border border-borde bg-hundido"
      />
      {fallo && (
        <p role="status" className="m-0 rounded-tarjeta border border-borde bg-hundido p-4 text-sm text-atenuado">
          No pudimos dibujar el mapa. La dirección está en {centro.lat.toFixed(5)}, {centro.lon.toFixed(5)}. {descripcion}
        </p>
      )}
    </>
  );
}
