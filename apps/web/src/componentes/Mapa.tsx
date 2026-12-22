import 'maplibre-gl/dist/maplibre-gl.css';
import type { EstacionCercana, Punto } from '@radiografia/dominio/contrato';
import { LngLatBounds, Map as MapaGL, Marker, NavigationControl, setWorkerUrl, type GeoJSONSource } from 'maplibre-gl';
import urlWorker from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import { useEffect, useRef, useState } from 'react';
import contorno from '../contorno/caba.json';
import { CATEGORIAS, type IdCategoria } from '../lib/categorias';
import { circuloGeoJson, LIMITES_DEL_MAPA, puntoA } from '../lib/geo';
import { extraerLugares, ZOOM_MINIMO_DE_LUGARES, type FeaturePoi, type Lugar } from '../lib/lugares';
import { DENSIDAD_ICONO, dibujarPin } from './iconos-del-mapa';

/** Estilos de OpenFreeMap (sin clave ni cuenta). La atribución la trae el propio estilo: no se agrega otra. */
export const ESTILOS = {
  claro: 'https://tiles.openfreemap.org/styles/positron',
  oscuro: 'https://tiles.openfreemap.org/styles/dark',
} as const;

/** La fuente vectorial de los dos estilos de OpenFreeMap (OpenMapTiles): de ahí salen los comercios, en la capa `poi`. */
export const FUENTE_VECTORIAL = 'openmaptiles';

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
  /** Un clic en el mapa o el fin de un arrastre del marcador. */
  onElegir?: (punto: Punto) => void;
  /** Qué categorías de comercios se dibujan. Vacío: ninguna. */
  categoriasActivas?: readonly IdCategoria[];
  /**
   * Los comercios y servicios que hay en el radio, ya cargados en el mapa. `null` cuando no se pueden saber todavía
   * (no hay lugar elegido, o el mapa está tan alejado que las teselas no traen todos). `para` dice de qué lugar y radio son
   * ("lat,lon,radio"): si ya no coincide con el actual, el resultado quedó viejo.
   */
  onLugares?: (lugares: Lugar[] | null, para: string | null) => void;
  /** Se tocó un pin del mapa. */
  onVerLugar?: (lugar: Lugar) => void;
  /** El lugar al que hay que mirar (se eligió en la lista): se centra y se marca con un aro. */
  enfocado?: Lugar | null;
  /** El centro de lo que se ve (sin lo que tapan los paneles), cada vez que el mapa termina de moverse. */
  onMover?: (centro: Punto) => void;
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

function aroDeEnfoque(color: string, rotulo: string): HTMLElement {
  const el = document.createElement('div');
  el.setAttribute('role', 'img');
  el.setAttribute('aria-label', rotulo);
  Object.assign(el.style, {
    width: '44px',
    height: '44px',
    borderRadius: '50%',
    border: `4px solid ${color}`,
    boxShadow: '0 0 0 2px rgb(255 255 255 / 0.9), 0 2px 8px rgb(0 0 0 / 0.35)',
    pointerEvents: 'none',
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

/**
 * Lo que tapan el buscador y el informe, que flotan sobre el mapa: en una pantalla ancha, la columna de la izquierda; en un
 * teléfono, el buscador con los chips arriba y la hoja del informe abajo. La cámara encuadra solo lo que queda libre.
 */
export function margenesLibres(): { top: number; right: number; bottom: number; left: number } {
  return window.innerWidth >= 1024 ? { top: 72, right: 48, bottom: 48, left: 456 } : { top: 250, right: 32, bottom: 200, left: 32 };
}

const VACIO = { type: 'FeatureCollection', features: [] } as const;
const nombreDeImagen = (id: string): string => `cat-${id}`;

/**
 * El mapa de la Ciudad: se puede mover, acercar y tocar para elegir un lugar. Con un lugar elegido muestra su marcador
 * (que se puede arrastrar), el círculo del radio, la estación de subte más cercana y, como pines, los comercios y servicios
 * de las categorías activas que hay alrededor.
 * Es un extra respecto del informe, que se entiende sin él: se carga bajo demanda.
 *
 * Se crea una sola vez (y de nuevo solo si cambia el tema, que cambia el estilo): elegir otro lugar o cambiar el radio
 * solo actualiza marcador, círculo y cámara. Recrearlo destruiría el contexto WebGL y volvería a pedir el estilo.
 */
export default function Mapa({
  punto,
  radioMetros,
  estacion,
  tema,
  descripcion,
  origen = 'busqueda',
  onElegir,
  categoriasActivas = [],
  onLugares,
  onVerLugar,
  enfocado = null,
  onMover,
}: MapaProps) {
  const contenedor = useRef<HTMLDivElement>(null);
  const mapaRef = useRef<MapaGL | null>(null);
  const listo = useRef(false);
  const [fallo, setFallo] = useState(false);

  // Lo último que se pidió, para que los manejadores del mapa (creados una vez) no lean valores viejos.
  const actual = useRef({ punto, radioMetros, estacion, origen, onElegir, categoriasActivas, onLugares, onVerLugar, onMover });
  actual.current = { punto, radioMetros, estacion, origen, onElegir, categoriasActivas, onLugares, onVerLugar, onMover };
  const marcadorLugar = useRef<Marker | null>(null);
  const marcadorEstacion = useRef<Marker | null>(null);
  const aroEnfocado = useRef<Marker | null>(null);
  const estacionDibujada = useRef<string | null>(null);
  const previo = useRef<{ clave: string | null; radio: number }>({ clave: null, radio: radioMetros });
  const camara = useRef<{ centro: [number, number]; zoom: number } | null>(null);
  const colores = useRef({ acento: '#1d5a6b', superficie: '#ffffff' });
  const lugaresPorId = useRef<Map<string, Lugar>>(new Map());
  const firmaDeLugares = useRef<string>('');

  const lat = estacion?.punto.lat;
  const lon = estacion?.punto.lon;

  /** Lee los comercios que las teselas ya cargaron, los dibuja y avisa cuáles hay. Solo hace algo si cambió el resultado. */
  function actualizarLugares(mapa: MapaGL): void {
    const { punto: p, radioMetros: radio, estacion: est, onLugares: avisar } = actual.current;
    const fuente = mapa.getSource('lugares') as GeoJSONSource | undefined;
    if (!fuente) return;
    let lugares: Lugar[] | null = null;
    if (p && mapa.getZoom() >= ZOOM_MINIMO_DE_LUGARES) {
      const features = mapa.querySourceFeatures(FUENTE_VECTORIAL, { sourceLayer: 'poi' }) as unknown as FeaturePoi[];
      lugares = extraerLugares(features, p, radio, est);
    }
    const firma = lugares === null ? 'sin-datos' : `${p?.lat},${p?.lon},${radio}|${lugares.map((l) => l.id).join(',')}`;
    if (firma === firmaDeLugares.current) return;
    firmaDeLugares.current = firma;
    lugaresPorId.current = new Map((lugares ?? []).map((l) => [l.id, l]));
    fuente.setData({
      type: 'FeatureCollection',
      features: (lugares ?? []).map((l) => ({
        type: 'Feature',
        properties: { id: l.id, cat: l.categoria, nombre: l.nombre ?? '' },
        geometry: { type: 'Point', coordinates: [l.punto.lon, l.punto.lat] },
      })),
    } as never);
    avisar?.(lugares, p ? `${p.lat},${p.lon},${radio}` : null);
  }

  /** El centro de lo que se VE (el área libre, sin lo que tapan los paneles): es lo que elige "Elegir el centro del mapa". */
  function avisarCentro(mapa: MapaGL): void {
    const m = margenesLibres();
    const ancho = contenedor.current?.clientWidth ?? 0;
    const alto = contenedor.current?.clientHeight ?? 0;
    const c = mapa.unproject([m.left + (ancho - m.left - m.right) / 2, m.top + (alto - m.top - m.bottom) / 2]);
    actual.current.onMover?.({ lat: c.lat, lon: c.lng });
  }

  /** Solo se ven los pines de las categorías activas. */
  function filtrarCategorias(mapa: MapaGL): void {
    const filtro = ['in', ['get', 'cat'], ['literal', [...actual.current.categoriasActivas]]] as never;
    for (const capa of ['lugares-icono', 'lugares-nombre']) if (mapa.getLayer(capa)) mapa.setFilter(capa, filtro);
  }

  /** Pone el marcador, el círculo y la estación según lo último pedido, y mueve la cámara si hace falta. */
  function sincronizar(mapa: MapaGL, inicial: boolean): void {
    const { punto: p, radioMetros: radio, estacion: est, origen: como } = actual.current;
    (mapa.getSource('radio') as GeoJSONSource | undefined)?.setData(p ? circuloGeoJson(p, radio) : (VACIO as never));

    if (!p) {
      marcadorLugar.current?.remove();
      marcadorLugar.current = null;
    } else {
      if (!marcadorLugar.current) {
        const m = new Marker({ element: marcador(colores.current.acento, colores.current.superficie, 'circulo', 'El lugar elegido'), draggable: true });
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
    if (!p) {
      actualizarLugares(mapa);
      return;
    }

    const limites = limitesDe(p, radio, est);
    if (inicial || (cambioElLugar && como === 'busqueda')) {
      mapa.fitBounds(limites, { padding: margenesLibres(), duration: inicial ? 0 : 700, maxZoom: 17 });
    } else if (cambioElLugar) {
      // Un clic o un arrastre: la persona ya está mirando ahí. Solo se acerca si el mapa está muy lejos o el punto quedó fuera.
      if (mapa.getZoom() < 13.5) mapa.easeTo({ center: [p.lon, p.lat], zoom: 14.5, duration: 500, padding: margenesLibres() });
      else if (!mapa.getBounds().contains([p.lon, p.lat])) mapa.easeTo({ center: [p.lon, p.lat], duration: 500, padding: margenesLibres() });
    } else if (cambioElRadio) {
      const vista = mapa.getBounds();
      const entra = vista.contains(limites.getSouthWest()) && vista.contains(limites.getNorthEast());
      if (!entra) mapa.fitBounds(limites, { padding: margenesLibres(), duration: 500, maxZoom: 17 });
    }
    actualizarLugares(mapa);
  }

  useEffect(() => {
    if (!contenedor.current) return;
    setFallo(false);
    // El build de Vite no emite el worker de MapLibre junto al chunk: hay que decirle dónde está.
    setWorkerUrl(urlWorker);
    const estilo = {
      acento: variable('--acento') || '#1d5a6b',
      superficie: variable('--superficie') || '#ffffff',
      sobreCat: variable('--sobre-cat') || '#ffffff',
    };
    colores.current = { acento: estilo.acento, superficie: estilo.superficie };
    const { acento } = estilo;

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
    firmaDeLugares.current = '';
    // Abajo a la derecha, como en los mapas de uso diario; sin brújula (el mapa no se gira).
    mapa.addControl(new NavigationControl({ showCompass: false }), 'bottom-right');
    if (!camara.current && !actual.current.punto) mapa.fitBounds(limitesDeLaCiudad(), { padding: margenesLibres(), duration: 0 });

    mapa.on('load', () => {
      listo.current = true;
      // El primer encuadre (la Ciudad entera o el lugar de un enlace) ocurrió antes de que se registrara "moveend".
      avisarCentro(mapa);
      // El contorno de la Ciudad: una línea fina y un velo muy suave adentro, para que se vea dónde empieza y termina el informe.
      mapa.addSource('ciudad', { type: 'geojson', data: contorno as never });
      mapa.addLayer({ id: 'ciudad-velo', type: 'fill', source: 'ciudad', paint: { 'fill-color': acento, 'fill-opacity': 0.05 } });
      mapa.addLayer({ id: 'ciudad-borde', type: 'line', source: 'ciudad', paint: { 'line-color': acento, 'line-width': 1.5, 'line-opacity': 0.7 } });
      mapa.addSource('radio', { type: 'geojson', data: VACIO as never });
      mapa.addLayer({ id: 'radio-relleno', type: 'fill', source: 'radio', paint: { 'fill-color': acento, 'fill-opacity': 0.12 } });
      mapa.addLayer({ id: 'radio-borde', type: 'line', source: 'radio', paint: { 'line-color': acento, 'line-width': 2 } });

      // Los pines de los comercios: una imagen por categoría (color + pictograma) y una capa de símbolos.
      for (const c of CATEGORIAS) {
        const pin = dibujarPin(c, { relleno: variable(c.variable), pictograma: estilo.sobreCat, aro: estilo.superficie });
        if (pin) mapa.addImage(nombreDeImagen(c.id), pin, { pixelRatio: DENSIDAD_ICONO });
      }
      mapa.addSource('lugares', { type: 'geojson', data: VACIO as never });
      mapa.addLayer({
        id: 'lugares-icono',
        type: 'symbol',
        source: 'lugares',
        layout: { 'icon-image': ['concat', 'cat-', ['get', 'cat']], 'icon-allow-overlap': true, 'icon-ignore-placement': true },
      });
      mapa.addLayer({
        id: 'lugares-nombre',
        type: 'symbol',
        source: 'lugares',
        minzoom: 16.3,
        layout: {
          'text-field': ['get', 'nombre'],
          'text-font': ['Noto Sans Regular'],
          'text-size': 11,
          'text-anchor': 'top',
          'text-offset': [0, 1.3],
          'text-max-width': 8,
          'text-optional': true,
        },
        paint: { 'text-color': variable('--tinta') || '#26221e', 'text-halo-color': estilo.superficie, 'text-halo-width': 1.5 },
      });
      filtrarCategorias(mapa);
      sincronizar(mapa, false);
    });

    mapa.on('click', (e) => {
      // Un pin no elige un lugar nuevo: abre ese comercio. Lo demás del mapa, sí.
      if (mapa.getLayer('lugares-icono')) {
        const tocados = mapa.queryRenderedFeatures(e.point, { layers: ['lugares-icono'] });
        const lugar = tocados.length > 0 ? lugaresPorId.current.get(String(tocados[0]!.properties?.['id'])) : undefined;
        if (lugar) {
          actual.current.onVerLugar?.(lugar);
          return;
        }
      }
      actual.current.onElegir?.({ lat: e.lngLat.lat, lon: e.lngLat.lng });
    });
    mapa.on('mouseenter', 'lugares-icono', () => (mapa.getCanvas().style.cursor = 'pointer'));
    mapa.on('mouseleave', 'lugares-icono', () => (mapa.getCanvas().style.cursor = ''));
    mapa.on('moveend', () => {
      const c = mapa.getCenter();
      camara.current = { centro: [c.lng, c.lat], zoom: mapa.getZoom() };
      avisarCentro(mapa);
    });
    // Cuando las teselas terminan de llegar (o de cambiar por un movimiento) se vuelve a mirar qué comercios hay.
    mapa.on('idle', () => {
      if (listo.current) actualizarLugares(mapa);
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
      aroEnfocado.current?.remove();
      marcadorLugar.current = null;
      marcadorEstacion.current = null;
      aroEnfocado.current = null;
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

  useEffect(() => {
    const mapa = mapaRef.current;
    if (mapa && listo.current) filtrarCategorias(mapa);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [categoriasActivas.join(',')]);

  // Un comercio elegido en la lista: se lo marca con un aro y se centra el mapa en él (sin cambiar el zoom si ya se ve).
  useEffect(() => {
    const mapa = mapaRef.current;
    aroEnfocado.current?.remove();
    aroEnfocado.current = null;
    if (!mapa || !enfocado) return;
    const nombre = enfocado.nombre ?? 'Sin nombre';
    aroEnfocado.current = new Marker({ element: aroDeEnfoque(colores.current.acento, `Lugar seleccionado: ${nombre}`) })
      .setLngLat([enfocado.punto.lon, enfocado.punto.lat])
      .addTo(mapa);
    if (!mapa.getBounds().contains([enfocado.punto.lon, enfocado.punto.lat])) mapa.easeTo({ center: [enfocado.punto.lon, enfocado.punto.lat], duration: 400 });
  }, [enfocado]);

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
      {fallo && (
        <p role="status" className="m-0 p-4 text-sm text-atenuado">
          No pudimos dibujar el mapa. Podés buscar una dirección igual. {descripcion}
        </p>
      )}
    </div>
  );
}
