import 'maplibre-gl/dist/maplibre-gl.css';
import type { EstacionCercana, Punto } from '@radiografia/dominio/contrato';
import { LngLatBounds, Map as MapaGL, Marker, NavigationControl, setWorkerUrl, type GeoJSONSource } from 'maplibre-gl';
import urlWorker from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import { useEffect, useRef, useState } from 'react';
import contorno from '../contorno/caba.json';
import { circuloGeoJson, LIMITES_DEL_MAPA, puntoA } from '../lib/geo';
import { Boton } from './Boton';

/** Estilos de OpenFreeMap (sin clave ni cuenta). La atribución la trae el propio estilo: no se agrega otra. */
export const ESTILOS = {
  claro: 'https://tiles.openfreemap.org/styles/positron',
  oscuro: 'https://tiles.openfreemap.org/styles/dark',
} as const;

export interface MapaProps {
  /** El lugar elegido: lleva el marcador y el círculo. `null`: todavía no se eligió ninguno y se ve toda la Ciudad. */
  punto: Punto | null;
  radioMetros: number;
  estacion?: EstacionCercana | undefined;
  tema: 'claro' | 'oscuro';
  /** Texto para lectores de pantalla. */
  descripcion: string;
  /**
   * Cómo se eligió el lugar. Una búsqueda por dirección encuadra el círculo entero; un clic o un arrastre en el mapa
   * no mueve la cámara más de lo necesario (la persona ya está mirando ahí).
   */
  origen?: 'busqueda' | 'mapa';
  /** Un clic en el mapa, el fin de un arrastre del marcador o el botón "Elegir el centro del mapa". */
  onElegir?: (punto: Punto) => void;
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

/** El encuadre de toda la Ciudad: el rectángulo de sus polígonos. */
function limitesDeLaCiudad(): LngLatBounds {
  const limites = new LngLatBounds();
  for (const poligono of contorno.geometry.coordinates) for (const [lon, lat] of poligono[0]!) limites.extend([lon!, lat!]);
  return limites;
}

const VACIO = { type: 'FeatureCollection', features: [] } as const;

/**
 * El mapa de la Ciudad: se puede mover, acercar y tocar para elegir un lugar. Con un lugar elegido muestra su marcador
 * (que se puede arrastrar), el círculo del radio y la estación de subte más cercana.
 * Es un extra respecto del informe, que se entiende sin él: se carga bajo demanda.
 *
 * Se crea una sola vez (y de nuevo solo si cambia el tema, que cambia el estilo): elegir otro lugar o cambiar el radio
 * solo actualiza marcador, círculo y cámara. Recrearlo destruiría el contexto WebGL y volvería a pedir el estilo.
 */
export default function Mapa({ punto, radioMetros, estacion, tema, descripcion, origen = 'busqueda', onElegir }: MapaProps) {
  const contenedor = useRef<HTMLDivElement>(null);
  const mapaRef = useRef<MapaGL | null>(null);
  const listo = useRef(false);
  const [fallo, setFallo] = useState(false);

  // Lo último que se pidió, para que los manejadores del mapa (creados una vez) no lean valores viejos.
  const actual = useRef({ punto, radioMetros, estacion, origen, onElegir });
  actual.current = { punto, radioMetros, estacion, origen, onElegir };
  const marcadorLugar = useRef<Marker | null>(null);
  const marcadorEstacion = useRef<Marker | null>(null);
  const estacionDibujada = useRef<string | null>(null);
  const previo = useRef<{ clave: string | null; radio: number }>({ clave: null, radio: radioMetros });
  const camara = useRef<{ centro: [number, number]; zoom: number } | null>(null);
  const colores = useRef({ acento: '#1d5a6b', superficie: '#ffffff' });

  const lat = estacion?.punto.lat;
  const lon = estacion?.punto.lon;

  /** Pone el marcador, el círculo y la estación según lo último pedido, y mueve la cámara si hace falta. */
  function sincronizar(mapa: MapaGL, inicial: boolean): void {
    const { punto: p, radioMetros: radio, estacion: est, origen: como } = actual.current;
    (mapa.getSource('radio') as GeoJSONSource | undefined)?.setData(p ? circuloGeoJson(p, radio) : (VACIO as never));

    if (!p) {
      marcadorLugar.current?.remove();
      marcadorLugar.current = null;
    } else {
      if (!marcadorLugar.current) {
        const m = new Marker({ element: marcador(colores.current.acento, colores.current.superficie, 'circulo', 'La dirección'), draggable: true });
        m.on('dragend', () => {
          const { lng, lat: la } = m.getLngLat();
          actual.current.onElegir?.({ lat: la, lon: lng });
        });
        marcadorLugar.current = m.setLngLat([p.lon, p.lat]).addTo(mapa);
      } else {
        marcadorLugar.current.setLngLat([p.lon, p.lat]);
      }
    }

    const claveEstacion = est ? `${est.nombre}|${est.punto.lat}|${est.punto.lon}` : null;
    if (claveEstacion !== estacionDibujada.current) {
      marcadorEstacion.current?.remove();
      marcadorEstacion.current = null;
      estacionDibujada.current = claveEstacion;
      if (est) {
        marcadorEstacion.current = new Marker({
          element: marcador(colores.current.superficie, colores.current.acento, 'cuadrado', `Estación ${est.nombre}, línea ${est.linea}`),
        })
          .setLngLat([est.punto.lon, est.punto.lat])
          .addTo(mapa);
      }
    }

    const clave = p ? `${p.lat},${p.lon}` : null;
    const cambioElLugar = clave !== previo.current.clave;
    const cambioElRadio = radio !== previo.current.radio;
    previo.current = { clave, radio };
    if (!p) return;

    const limites = limitesDe(p, radio, est);
    if (inicial || (cambioElLugar && como === 'busqueda')) {
      mapa.fitBounds(limites, { padding: 40, duration: inicial ? 0 : 700, maxZoom: 17 });
    } else if (cambioElLugar) {
      // Un clic o un arrastre: la persona ya está mirando ahí. Solo se acerca si el mapa está muy lejos o el punto quedó fuera.
      if (mapa.getZoom() < 13.5) mapa.easeTo({ center: [p.lon, p.lat], zoom: 14.5, duration: 500 });
      else if (!mapa.getBounds().contains([p.lon, p.lat])) mapa.easeTo({ center: [p.lon, p.lat], duration: 500 });
    } else if (cambioElRadio) {
      const vista = mapa.getBounds();
      const entra = vista.contains(limites.getSouthWest()) && vista.contains(limites.getNorthEast());
      if (!entra) mapa.fitBounds(limites, { padding: 40, duration: 500, maxZoom: 17 });
    }
  }

  useEffect(() => {
    if (!contenedor.current) return;
    setFallo(false);
    // El build de Vite no emite el worker de MapLibre junto al chunk: hay que decirle dónde está.
    setWorkerUrl(urlWorker);
    colores.current = { acento: variable('--acento') || '#1d5a6b', superficie: variable('--superficie') || '#ffffff' };
    const acento = colores.current.acento;

    let mapa: MapaGL;
    try {
      mapa = new MapaGL({
        container: contenedor.current,
        style: ESTILOS[tema],
        // Si se recrea por el cambio de tema, la persona sigue mirando el mismo lugar.
        center: camara.current?.centro ?? [-58.4433, -34.6144],
        zoom: camara.current?.zoom ?? 10.5,
        minZoom: 10,
        maxBounds: [
          [LIMITES_DEL_MAPA.oeste, LIMITES_DEL_MAPA.sur],
          [LIMITES_DEL_MAPA.este, LIMITES_DEL_MAPA.norte],
        ],
      });
    } catch {
      setFallo(true); // sin WebGL
      return;
    }
    mapaRef.current = mapa;
    listo.current = false;
    mapa.addControl(new NavigationControl({ showCompass: false }), 'top-right');
    if (!camara.current && !actual.current.punto) mapa.fitBounds(limitesDeLaCiudad(), { padding: 24, duration: 0 });

    mapa.on('load', () => {
      listo.current = true;
      // El contorno de la Ciudad: una línea fina y un velo muy suave adentro, para que se vea dónde empieza y termina el informe.
      mapa.addSource('ciudad', { type: 'geojson', data: contorno as never });
      mapa.addLayer({ id: 'ciudad-velo', type: 'fill', source: 'ciudad', paint: { 'fill-color': acento, 'fill-opacity': 0.05 } });
      mapa.addLayer({ id: 'ciudad-borde', type: 'line', source: 'ciudad', paint: { 'line-color': acento, 'line-width': 1.5, 'line-opacity': 0.7 } });
      mapa.addSource('radio', { type: 'geojson', data: VACIO as never });
      mapa.addLayer({ id: 'radio-relleno', type: 'fill', source: 'radio', paint: { 'fill-color': acento, 'fill-opacity': 0.14 } });
      mapa.addLayer({ id: 'radio-borde', type: 'line', source: 'radio', paint: { 'line-color': acento, 'line-width': 2 } });
      sincronizar(mapa, false);
    });

    mapa.on('click', (e) => actual.current.onElegir?.({ lat: e.lngLat.lat, lon: e.lngLat.lng }));
    mapa.on('moveend', () => {
      const c = mapa.getCenter();
      camara.current = { centro: [c.lng, c.lat], zoom: mapa.getZoom() };
    });

    mapa.on('error', (e) => {
      // Un tile que no llega no es un mapa roto: se ve un hueco y MapLibre lo reintenta. Solo cuenta el estilo base.
      const deTile = (e as { sourceId?: string }).sourceId !== undefined;
      if (!deTile && !mapa.isStyleLoaded()) setFallo(true);
    });

    // Con un lugar ya elegido (la web se abrió con un enlace) el mapa nace encuadrado en él, sin animación.
    if (actual.current.punto) {
      previo.current = { clave: null, radio: actual.current.radioMetros };
      sincronizar(mapa, true);
    }

    return () => {
      marcadorLugar.current?.remove();
      marcadorEstacion.current?.remove();
      marcadorLugar.current = null;
      marcadorEstacion.current = null;
      estacionDibujada.current = null;
      mapa.remove();
      mapaRef.current = null;
      listo.current = false;
    };
    // Solo el tema recrea el mapa; todo lo demás lo maneja el efecto de abajo sin destruirlo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tema]);

  useEffect(() => {
    const mapa = mapaRef.current;
    if (!mapa || !listo.current) return;
    sincronizar(mapa, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [punto?.lat, punto?.lon, radioMetros, origen, lat, lon]);

  function elegirElCentro(): void {
    const c = mapaRef.current?.getCenter();
    if (c) onElegir?.({ lat: c.lat, lon: c.lng });
  }

  return (
    <div className="absolute inset-0 overflow-hidden bg-hundido">
      <div
        ref={contenedor}
        // Una región con nombre y no role="img": el mapa contiene controles (el lienzo, la atribución) y marcadores con nombre.
        role="region"
        aria-label={descripcion}
        hidden={fallo}
        // MapLibre le pone position: relative a su contenedor (pisa a "absolute"): el tamaño se lo da el alto y ancho completos.
        className="h-full w-full"
      />
      {fallo ? (
        <p role="status" className="m-0 p-4 text-sm text-atenuado">
          No pudimos dibujar el mapa. Podés buscar una dirección igual. {descripcion}
        </p>
      ) : (
        <>
          {/* La mira marca el centro: es lo que elige el botón. No tiene significado propio, por eso está oculta a los lectores. */}
          <div aria-hidden="true" className="pointer-events-none absolute left-1/2 top-1/2 h-5 w-5 -translate-x-1/2 -translate-y-1/2 opacity-70">
            <span className="absolute left-1/2 top-0 h-full w-0.5 -translate-x-1/2 bg-acento" />
            <span className="absolute left-0 top-1/2 h-0.5 w-full -translate-y-1/2 bg-acento" />
          </div>
          {/* Arriba a la izquierda: abajo lo tapa la atribución del mapa, que en un teléfono ocupa dos renglones. */}
          <div className="pointer-events-none absolute left-3 top-3 flex max-w-[calc(100%-5rem)] flex-col items-start gap-2">
            {onElegir && (
              <Boton variante="secundario" onClick={elegirElCentro} className="pointer-events-auto whitespace-nowrap shadow-tarjeta">
                Elegir el centro del mapa
              </Boton>
            )}
            {!punto && (
              <p className="m-0 max-w-[16rem] rounded-control bg-superficie px-3 py-2 text-sm text-tinta shadow-tarjeta">
                Tocá el mapa para ver el informe de ese lugar.
              </p>
            )}
          </div>
        </>
      )}
    </div>
  );
}
