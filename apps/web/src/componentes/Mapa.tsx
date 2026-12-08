import 'maplibre-gl/dist/maplibre-gl.css';
import type { EstacionCercana, Punto } from '@radiografia/dominio/contrato';
import { LngLatBounds, Map as MapaGL, Marker, setWorkerUrl } from 'maplibre-gl';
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

/**
 * Mapa con la dirección, el círculo del radio y la estación de subte más cercana.
 * Se carga bajo demanda (import dinámico) y es un extra: el informe se entiende sin él.
 */
export default function Mapa({ centro, radioMetros, estacion, tema, descripcion }: MapaProps) {
  const contenedor = useRef<HTMLDivElement>(null);
  const [fallo, setFallo] = useState(false);
  const lat = estacion?.punto.lat;
  const lon = estacion?.punto.lon;

  useEffect(() => {
    if (!contenedor.current) return;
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

    const circulo = circuloGeoJson(centro, radioMetros);
    mapa.on('load', () => {
      mapa.addSource('radio', { type: 'geojson', data: circulo });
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

    // Encuadra el círculo y, si está, la estación.
    const norte = puntoA(centro, radioMetros, 0);
    const sur = puntoA(centro, radioMetros, 180);
    const este = puntoA(centro, radioMetros, 90);
    const oeste = puntoA(centro, radioMetros, 270);
    const limites = new LngLatBounds([oeste.lon, sur.lat], [este.lon, norte.lat]);
    if (lat !== undefined && lon !== undefined) limites.extend([lon, lat]);
    mapa.fitBounds(limites, { padding: 40, duration: 0, maxZoom: 17 });

    mapa.on('error', (e) => {
      // Si ni siquiera carga el estilo, se muestra la alternativa en texto.
      if (!mapa.isStyleLoaded() && /style|Failed to fetch/i.test(String(e.error?.message ?? ''))) setFallo(true);
    });

    return () => {
      marcadores.forEach((m) => m.remove());
      mapa.remove();
    };
  }, [centro.lat, centro.lon, radioMetros, lat, lon, tema]);

  if (fallo) {
    return (
      <p className="m-0 rounded-tarjeta border border-borde bg-hundido p-4 text-sm text-atenuado">
        No pudimos dibujar el mapa. La dirección está en {centro.lat.toFixed(5)}, {centro.lon.toFixed(5)}. {descripcion}
      </p>
    );
  }
  return <div ref={contenedor} role="img" aria-label={descripcion} className="h-80 w-full overflow-hidden rounded-tarjeta border border-borde bg-hundido" />;
}
