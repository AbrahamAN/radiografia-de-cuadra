import { act, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { distanciaM } from '../src/lib/geo';

// MapLibre necesita WebGL, que jsdom no tiene: se lo reemplaza por un doble que registra lo que el componente le pide.
const mapas = vi.hoisted(() => {
  interface Fuente {
    setData: ReturnType<typeof vi.fn>;
  }
  interface Instancia {
    opciones: Record<string, unknown>;
    manejadores: Record<string, ((e?: unknown) => void)[]>;
    fuente: Fuente;
    fuenteLugares: Fuente;
    capas: { id: string; [k: string]: unknown }[];
    remove: ReturnType<typeof vi.fn>;
    fitBounds: ReturnType<typeof vi.fn>;
    easeTo: ReturnType<typeof vi.fn>;
    addControl: ReturnType<typeof vi.fn>;
    addImage: ReturnType<typeof vi.fn>;
    setFilter: ReturnType<typeof vi.fn>;
    zoom: number;
    centro: { lng: number; lat: number };
    estiloCargado: boolean;
  }
  interface Marcador {
    element: HTMLElement;
    opciones: { draggable?: boolean };
    remove: ReturnType<typeof vi.fn>;
    lngLat: [number, number] | null;
    manejadores: Record<string, (() => void)[]>;
  }
  return {
    instancias: [] as Instancia[],
    marcadores: [] as Marcador[],
    falla: { valor: false },
    /** Lo que responde `getBounds().contains(...)`: si el punto o el círculo ya se ven en pantalla. */
    enVista: { valor: true },
    /** Lo que devuelve `querySourceFeatures` (la capa `poi` de las teselas cargadas). */
    features: { valor: [] as unknown[] },
    /** Lo que devuelve `queryRenderedFeatures` (los pines bajo el dedo). */
    tocados: { valor: [] as unknown[] },
  };
});

vi.mock('maplibre-gl', () => {
  class MapaFalso {
    manejadores: Record<string, ((e?: unknown) => void)[]> = {};
    fuente = { setData: vi.fn() };
    fuenteLugares = { setData: vi.fn() };
    fuentesAgregadas = new Set<string>();
    capas: { id: string; [k: string]: unknown }[] = [];
    remove = vi.fn();
    fitBounds = vi.fn();
    easeTo = vi.fn();
    addControl = vi.fn();
    addImage = vi.fn();
    setFilter = vi.fn();
    zoom = 10.5;
    centro = { lng: -58.44, lat: -34.61 };
    estiloCargado = false;
    opciones: Record<string, unknown>;
    constructor(opciones: Record<string, unknown>) {
      if (mapas.falla.valor) throw new Error('WebGL no disponible');
      this.opciones = opciones;
      mapas.instancias.push(this as never);
    }
    on(evento: string, ...resto: unknown[]) {
      // Con capa (`on('click', capa, cb)`) el manejador va al final; los de capa se guardan con su nombre.
      const cb = resto[resto.length - 1] as (e?: unknown) => void;
      const clave = resto.length > 1 ? `${evento}:${String(resto[0])}` : evento;
      (this.manejadores[clave] ??= []).push(cb);
    }
    addSource(id: string) {
      this.fuentesAgregadas.add(id);
    }
    addLayer(capa: { id: string }) {
      this.capas.push(capa);
    }
    getLayer(id: string) {
      return this.capas.find((c) => c.id === id);
    }
    getSource(id: string) {
      // Hasta que carga el estilo y se agregan las fuentes, MapLibre devuelve undefined.
      if (!this.fuentesAgregadas.has(id)) return undefined;
      return id === 'radio' ? this.fuente : id === 'lugares' ? this.fuenteLugares : {};
    }
    isStyleLoaded() {
      return this.estiloCargado;
    }
    getZoom() {
      return this.zoom;
    }
    getCenter() {
      return this.centro;
    }
    unproject() {
      return { lng: this.centro.lng, lat: this.centro.lat };
    }
    getBounds() {
      return { contains: () => mapas.enVista.valor };
    }
    getCanvas() {
      return { style: {} as Record<string, string> };
    }
    querySourceFeatures() {
      return mapas.features.valor;
    }
    queryRenderedFeatures() {
      return mapas.tocados.valor;
    }
  }
  class MarcadorFalso {
    element: HTMLElement;
    opciones: { draggable?: boolean };
    remove = vi.fn();
    lngLat: [number, number] | null = null;
    manejadores: Record<string, (() => void)[]> = {};
    constructor(o: { element: HTMLElement; draggable?: boolean }) {
      this.element = o.element;
      this.opciones = { ...(o.draggable === undefined ? {} : { draggable: o.draggable }) };
      mapas.marcadores.push(this as never);
    }
    setLngLat(p: [number, number]) {
      this.lngLat = p;
      return this;
    }
    getLngLat() {
      return { lng: this.lngLat![0], lat: this.lngLat![1] };
    }
    on(evento: string, cb: () => void) {
      (this.manejadores[evento] ??= []).push(cb);
      return this;
    }
    addTo() {
      return this;
    }
  }
  class LimitesFalsos {
    extend() {
      return this;
    }
    getSouthWest() {
      return [0, 0];
    }
    getNorthEast() {
      return [1, 1];
    }
  }
  return { Map: MapaFalso, Marker: MarcadorFalso, LngLatBounds: LimitesFalsos, NavigationControl: class {}, setWorkerUrl: vi.fn() };
});

// El dibujo de los pines usa un canvas, que jsdom no tiene.
vi.mock('../src/componentes/iconos-del-mapa', () => ({ DENSIDAD_ICONO: 2, dibujarPin: vi.fn(() => ({ width: 64, height: 64, data: new Uint8ClampedArray(4) })) }));

import Mapa, { margenesLibres, type MapaProps } from '../src/componentes/Mapa';
import { MapaCargable } from '../src/componentes/MapaCargable';
import { CATEGORIAS } from '../src/lib/categorias';
import type { Lugar } from '../src/lib/lugares';

const punto = { lat: -34.603939, lon: -58.384222 };
const estacion = { nombre: 'Tribunales - Teatro Colón', linea: 'D', distanciaMetros: 275, punto: { lat: -34.6016, lon: -58.3855 } };
const emitir = (m: (typeof mapas.instancias)[number], evento: string, dato?: unknown): void => {
  for (const cb of m.manejadores[evento] ?? []) cb(dato);
};
const cargar = (m: (typeof mapas.instancias)[number]): void => {
  act(() => {
    m.estiloCargado = true;
    emitir(m, 'load');
  });
};
const propiedades: MapaProps = { punto, radioMetros: 300, estacion, tema: 'claro', descripcion: 'Mapa de prueba' };

/** Una feature de la capa `poi` a `norteM` metros al norte del punto. */
const poi = (clase: string, subclase: string, name: string | undefined, norteM: number) => ({
  properties: { class: clase, subclass: subclase, ...(name === undefined ? {} : { name }) },
  geometry: { type: 'Point', coordinates: [punto.lon, punto.lat + norteM / 111_000] },
});

beforeEach(() => {
  mapas.instancias.length = 0;
  mapas.marcadores.length = 0;
  mapas.falla.valor = false;
  mapas.enVista.valor = true;
  mapas.features.valor = [];
  mapas.tocados.valor = [];
});

describe('Mapa: lo que se dibuja', () => {
  it('es una región con nombre (no role="img", que no puede contener controles) y sus marcadores son imágenes con nombre', () => {
    render(<Mapa {...propiedades} />);
    expect(screen.getByRole('region', { name: 'Mapa de prueba' })).toBeInTheDocument();
    expect(screen.queryByRole('img', { name: 'Mapa de prueba' })).not.toBeInTheDocument();
    const rotulos = mapas.marcadores.map((m) => [m.element.getAttribute('role'), m.element.getAttribute('aria-label')]);
    expect(rotulos).toEqual([
      ['img', 'El lugar elegido'],
      ['img', 'Estación Tribunales - Teatro Colón, línea D'],
    ]);
  });

  it('el marcador del lugar se puede arrastrar y el de la estación no', () => {
    render(<Mapa {...propiedades} />);
    expect(mapas.marcadores.map((m) => m.opciones.draggable)).toEqual([true, undefined]);
  });

  it('se crea con el estilo del tema, limitado a la zona de la Ciudad, y NO agrega una atribución propia (la trae el estilo)', () => {
    render(<Mapa {...propiedades} tema="oscuro" />);
    const { opciones } = mapas.instancias[0]!;
    expect(opciones['style']).toBe('https://tiles.openfreemap.org/styles/dark');
    expect(opciones).not.toHaveProperty('attributionControl');
    expect(opciones['maxBounds']).toBeDefined();
    expect(opciones['minZoom']).toBeDefined();
    // Es el mapa principal de la pantalla: se mueve con un dedo o con la rueda, no con gestos cooperativos.
    expect(opciones).not.toHaveProperty('cooperativeGestures');
  });

  it('sin lugar elegido muestra la Ciudad entera, sin marcadores ni círculo', () => {
    render(<Mapa {...propiedades} punto={null} estacion={undefined} />);
    const mapa = mapas.instancias[0]!;
    expect(mapas.marcadores).toHaveLength(0);
    expect(mapa.fitBounds).toHaveBeenCalledOnce(); // el encuadre de la Ciudad
    cargar(mapa);
    expect(mapa.fuente.setData).toHaveBeenCalledWith({ type: 'FeatureCollection', features: [] });
  });

  it('con un lugar elegido nace encuadrado en el círculo, sin animación, y dibuja el círculo del radio', () => {
    render(<Mapa {...propiedades} />);
    const mapa = mapas.instancias[0]!;
    expect(mapa.fitBounds).toHaveBeenCalledOnce();
    expect(mapa.fitBounds.mock.calls[0]![1]).toMatchObject({ duration: 0 });
    cargar(mapa);
    const circulo = mapa.fuente.setData.mock.calls[0]![0] as { geometry: { coordinates: [number, number][][] } };
    for (const [lon, lat] of circulo.geometry.coordinates[0]!) expect(distanciaM(punto, { lat, lon })).toBeCloseTo(300, 1);
  });

  it('los controles de zoom van abajo a la derecha y avisa el centro apenas carga (el botón "elegir el centro" lo necesita)', () => {
    const onMover = vi.fn();
    render(<Mapa {...propiedades} punto={null} onMover={onMover} />);
    const mapa = mapas.instancias[0]!;
    expect(mapa.addControl).toHaveBeenCalledWith(expect.anything(), 'bottom-right');
    cargar(mapa);
    expect(onMover).toHaveBeenCalledWith({ lat: -34.61, lon: -58.44 });
    mapa.centro = { lng: -58.5, lat: -34.65 };
    act(() => emitir(mapa, 'moveend'));
    expect(onMover).toHaveBeenLastCalledWith({ lat: -34.65, lon: -58.5 });
  });
});

describe('Mapa: la cámara encuadra solo lo que no tapan los paneles', () => {
  const ancho = (px: number): void => {
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: px });
  };

  it('en una pantalla ancha deja libre la columna de la izquierda; en un teléfono, el buscador de arriba y la hoja de abajo', () => {
    ancho(1280);
    expect(margenesLibres().left).toBeGreaterThan(432); // el panel mide 26 rem
    ancho(390);
    const m = margenesLibres();
    expect(m.top).toBeGreaterThan(200);
    expect(m.bottom).toBeGreaterThan(168); // la hoja cerrada mide 10,5 rem
    expect(m.left).toBeLessThan(50);
    ancho(1024);
  });

  it('el encuadre del círculo, de la Ciudad y el acercamiento usan esos márgenes', () => {
    ancho(1280);
    const { rerender } = render(<Mapa {...propiedades} punto={null} estacion={undefined} />);
    const mapa = mapas.instancias[0]!;
    expect(mapa.fitBounds.mock.calls[0]![1]).toMatchObject({ padding: margenesLibres() });
    cargar(mapa);
    rerender(<Mapa {...propiedades} origen="busqueda" />);
    expect(mapa.fitBounds.mock.calls.at(-1)![1]).toMatchObject({ padding: margenesLibres() });
    mapa.zoom = 11;
    rerender(<Mapa {...propiedades} punto={{ lat: -34.6, lon: -58.4 }} origen="mapa" />);
    expect(mapa.easeTo.mock.calls.at(-1)![0]).toMatchObject({ padding: margenesLibres() });
    ancho(1024);
  });
});

describe('Mapa: elegir un lugar', () => {
  it('un clic en el mapa elige ese punto', () => {
    const onElegir = vi.fn();
    render(<Mapa {...propiedades} punto={null} onElegir={onElegir} />);
    act(() => emitir(mapas.instancias[0]!, 'click', { lngLat: { lat: -34.6, lng: -58.4 }, point: { x: 1, y: 1 } }));
    expect(onElegir).toHaveBeenCalledWith({ lat: -34.6, lon: -58.4 });
  });

  it('arrastrar el marcador y soltarlo elige el punto donde quedó', () => {
    const onElegir = vi.fn();
    render(<Mapa {...propiedades} onElegir={onElegir} />);
    const marcador = mapas.marcadores[0]!;
    marcador.lngLat = [-58.39, -34.61];
    act(() => marcador.manejadores['dragend']!.forEach((cb) => cb()));
    expect(onElegir).toHaveBeenCalledWith({ lat: -34.61, lon: -58.39 });
  });

  it('los manejadores usan siempre el onElegir más reciente (el mapa se crea una sola vez)', () => {
    const viejo = vi.fn();
    const nuevo = vi.fn();
    const { rerender } = render(<Mapa {...propiedades} punto={null} onElegir={viejo} />);
    rerender(<Mapa {...propiedades} punto={null} onElegir={nuevo} />);
    act(() => emitir(mapas.instancias[0]!, 'click', { lngLat: { lat: -34.6, lng: -58.4 }, point: { x: 1, y: 1 } }));
    expect(viejo).not.toHaveBeenCalled();
    expect(nuevo).toHaveBeenCalledOnce();
  });

  it('ya no hay botones ni mira dentro del mapa: eso vive en el buscador', () => {
    render(<Mapa {...propiedades} onElegir={() => undefined} />);
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});

describe('Mapa: qué hay alrededor (pines de comercios)', () => {
  const alrededor = (): unknown[] => [
    poi('pharmacy', 'pharmacy', 'Farmacia Uno', 50),
    poi('pharmacy', 'pharmacy', 'Farmacia Uno', 50), // el mismo punto, repetido por otra tesela
    poi('butcher', 'butcher', 'Carnicería Don Pepe', 120),
    poi('bar', 'bar', 'Bar de la Esquina', 200),
    poi('pharmacy', 'pharmacy', 'Farmacia Lejana', 900), // fuera del radio
    poi('bus', 'bus_stop', 'Parada', 30), // no es una categoría
  ];

  it('al cargar crea una imagen por categoría, una fuente y las capas de pines con nombre, y filtra por las categorías activas', () => {
    render(<Mapa {...propiedades} categoriasActivas={['farmacias', 'carnicerias']} />);
    const mapa = mapas.instancias[0]!;
    cargar(mapa);
    expect(mapa.addImage).toHaveBeenCalledTimes(CATEGORIAS.length);
    expect(mapa.addImage.mock.calls[0]![0]).toBe('cat-subte');
    expect(mapa.addImage.mock.calls[0]![2]).toEqual({ pixelRatio: 2 });
    expect(mapa.capas.map((c) => c.id)).toEqual(expect.arrayContaining(['lugares-icono', 'lugares-nombre']));
    expect(mapa.setFilter).toHaveBeenCalledWith('lugares-icono', ['in', ['get', 'cat'], ['literal', ['farmacias', 'carnicerias']]]);
  });

  it('prender o apagar una categoría solo cambia el filtro: no recrea el mapa ni vuelve a leer nada', () => {
    const { rerender } = render(<Mapa {...propiedades} categoriasActivas={['farmacias']} />);
    const mapa = mapas.instancias[0]!;
    cargar(mapa);
    mapa.setFilter.mockClear();
    rerender(<Mapa {...propiedades} categoriasActivas={['farmacias', 'bares']} />);
    expect(mapa.setFilter).toHaveBeenCalledWith('lugares-icono', ['in', ['get', 'cat'], ['literal', ['farmacias', 'bares']]]);
    expect(mapas.instancias).toHaveLength(1);
    rerender(<Mapa {...propiedades} categoriasActivas={[]} />);
    expect(mapa.setFilter).toHaveBeenCalledWith('lugares-icono', ['in', ['get', 'cat'], ['literal', []]]);
  });

  it('con el mapa acercado lee los comercios del radio, sin duplicados ni los de afuera, y los avisa con el lugar y radio para los que valen', () => {
    const onLugares = vi.fn();
    mapas.features.valor = alrededor();
    render(<Mapa {...propiedades} onLugares={onLugares} />);
    const mapa = mapas.instancias[0]!;
    mapa.zoom = 15.5;
    cargar(mapa);
    const [lugares, para] = onLugares.mock.calls.at(-1)! as [Lugar[], string];
    expect(para).toBe(`${punto.lat},${punto.lon},300`);
    expect(lugares.map((l) => [l.categoria, l.nombre])).toEqual([
      ['farmacias', 'Farmacia Uno'],
      ['carnicerias', 'Carnicería Don Pepe'],
      ['bares', 'Bar de la Esquina'],
    ]);
    const dibujados = mapa.fuenteLugares.setData.mock.calls.at(-1)![0] as { features: { properties: { cat: string; nombre: string } }[] };
    expect(dibujados.features.map((f) => f.properties.cat)).toEqual(['farmacias', 'carnicerias', 'bares']);
  });

  it('con el mapa muy alejado no inventa un resultado parcial: avisa null (las teselas de zoom bajo no traen todos los comercios)', () => {
    const onLugares = vi.fn();
    mapas.features.valor = alrededor();
    render(<Mapa {...propiedades} onLugares={onLugares} />);
    const mapa = mapas.instancias[0]!;
    mapa.zoom = 12;
    cargar(mapa);
    expect(onLugares).toHaveBeenLastCalledWith(null, `${punto.lat},${punto.lon},300`); // sin datos PARA este lugar
  });

  it('no repite el aviso ni vuelve a dibujar si el resultado es el mismo (el evento "idle" llega después de cada dibujo)', () => {
    const onLugares = vi.fn();
    mapas.features.valor = alrededor();
    render(<Mapa {...propiedades} onLugares={onLugares} />);
    const mapa = mapas.instancias[0]!;
    mapa.zoom = 15.5;
    cargar(mapa);
    const avisos = onLugares.mock.calls.length;
    const dibujos = mapa.fuenteLugares.setData.mock.calls.length;
    for (let i = 0; i < 5; i++) act(() => emitir(mapa, 'idle'));
    expect(onLugares.mock.calls.length).toBe(avisos);
    expect(mapa.fuenteLugares.setData.mock.calls.length).toBe(dibujos);
  });

  it('cuando llegan más teselas (idle) y aparecen comercios nuevos, se actualiza', () => {
    const onLugares = vi.fn();
    mapas.features.valor = [poi('pharmacy', 'pharmacy', 'Farmacia Uno', 50)];
    render(<Mapa {...propiedades} onLugares={onLugares} />);
    const mapa = mapas.instancias[0]!;
    mapa.zoom = 15.5;
    cargar(mapa);
    mapas.features.valor = alrededor();
    act(() => emitir(mapa, 'idle'));
    expect((onLugares.mock.calls.at(-1)![0] as Lugar[]).length).toBe(3);
  });

  it('cambiar el radio vuelve a leer con el radio nuevo', () => {
    const onLugares = vi.fn();
    mapas.features.valor = alrededor();
    const { rerender } = render(<Mapa {...propiedades} radioMetros={100} onLugares={onLugares} />);
    const mapa = mapas.instancias[0]!;
    mapa.zoom = 15.5;
    cargar(mapa);
    expect((onLugares.mock.calls.at(-1)![0] as Lugar[]).map((l) => l.nombre)).toEqual(['Farmacia Uno']);
    rerender(<Mapa {...propiedades} radioMetros={250} onLugares={onLugares} />);
    expect((onLugares.mock.calls.at(-1)![0] as Lugar[]).length).toBe(3);
    expect(onLugares.mock.calls.at(-1)![1]).toBe(`${punto.lat},${punto.lon},250`);
  });

  it('sin lugar elegido no hay nada que leer: avisa null', () => {
    const onLugares = vi.fn();
    mapas.features.valor = alrededor();
    render(<Mapa {...propiedades} punto={null} estacion={undefined} onLugares={onLugares} />);
    const mapa = mapas.instancias[0]!;
    mapa.zoom = 15.5;
    cargar(mapa);
    expect(onLugares).toHaveBeenLastCalledWith(null, null);
  });

  it('tocar un pin abre ese comercio y NO elige un lugar nuevo; tocar otra parte del mapa sí', () => {
    const onElegir = vi.fn();
    const onVerLugar = vi.fn();
    mapas.features.valor = alrededor();
    render(<Mapa {...propiedades} onElegir={onElegir} onVerLugar={onVerLugar} />);
    const mapa = mapas.instancias[0]!;
    mapa.zoom = 15.5;
    cargar(mapa);
    const dibujados = mapa.fuenteLugares.setData.mock.calls.at(-1)![0] as { features: { properties: { id: string } }[] };

    mapas.tocados.valor = [{ properties: { id: dibujados.features[1]!.properties.id } }];
    act(() => emitir(mapa, 'click', { lngLat: { lat: -34.6, lng: -58.4 }, point: { x: 5, y: 5 } }));
    expect(onVerLugar).toHaveBeenCalledOnce();
    expect((onVerLugar.mock.calls[0]![0] as Lugar).nombre).toBe('Carnicería Don Pepe');
    expect(onElegir).not.toHaveBeenCalled();

    mapas.tocados.valor = [];
    act(() => emitir(mapa, 'click', { lngLat: { lat: -34.6, lng: -58.4 }, point: { x: 5, y: 5 } }));
    expect(onElegir).toHaveBeenCalledOnce();
  });

  it('un pin con un id que ya no existe no rompe nada: cuenta como un clic en el mapa', () => {
    const onElegir = vi.fn();
    render(<Mapa {...propiedades} onElegir={onElegir} />);
    const mapa = mapas.instancias[0]!;
    cargar(mapa);
    mapas.tocados.valor = [{ properties: { id: 'ya-no-esta' } }];
    act(() => emitir(mapa, 'click', { lngLat: { lat: -34.6, lng: -58.4 }, point: { x: 5, y: 5 } }));
    expect(onElegir).toHaveBeenCalledOnce();
  });

  it('el comercio elegido en la lista lleva un aro con nombre y centra el mapa solo si no se ve; al soltarlo se va', () => {
    const enfocado: Lugar = { id: 'x', categoria: 'farmacias', nombre: 'Farmacia Uno', punto: { lat: -34.6, lon: -58.39 }, distanciaMetros: 50 };
    const { rerender } = render(<Mapa {...propiedades} />);
    const mapa = mapas.instancias[0]!;
    cargar(mapa);
    rerender(<Mapa {...propiedades} enfocado={enfocado} />);
    const aro = mapas.marcadores.at(-1)!;
    expect(aro.element.getAttribute('aria-label')).toBe('Lugar seleccionado: Farmacia Uno');
    expect(aro.lngLat).toEqual([-58.39, -34.6]);
    expect(mapa.easeTo).not.toHaveBeenCalled(); // ya se veía

    mapas.enVista.valor = false;
    rerender(<Mapa {...propiedades} enfocado={{ ...enfocado, id: 'y', nombre: null }} />);
    expect(aro.remove).toHaveBeenCalledOnce();
    expect(mapa.easeTo).toHaveBeenCalledWith(expect.objectContaining({ center: [-58.39, -34.6] }));
    expect(mapas.marcadores.at(-1)!.element.getAttribute('aria-label')).toBe('Lugar seleccionado: Sin nombre');

    const ultimo = mapas.marcadores.at(-1)!;
    rerender(<Mapa {...propiedades} enfocado={null} />);
    expect(ultimo.remove).toHaveBeenCalledOnce();
  });
});

describe('Mapa: cambios sin recrearlo', () => {
  it('cambiar el radio NO recrea el mapa: solo actualiza el círculo', () => {
    const { rerender } = render(<Mapa {...propiedades} />);
    const mapa = mapas.instancias[0]!;
    cargar(mapa);
    const llamadas = mapa.fuente.setData.mock.calls.length;

    rerender(<Mapa {...propiedades} radioMetros={450} />);
    expect(mapas.instancias).toHaveLength(1); // no se destruyó el contexto WebGL ni se pidió el estilo de nuevo
    expect(mapa.remove).not.toHaveBeenCalled();
    expect(mapa.fuente.setData.mock.calls.length).toBe(llamadas + 1);
    const circulo = mapa.fuente.setData.mock.calls.at(-1)![0] as { geometry: { coordinates: [number, number][][] } };
    for (const [lon, lat] of circulo.geometry.coordinates[0]!) expect(distanciaM(punto, { lat, lon })).toBeCloseTo(450, 1);
  });

  it('un radio mayor solo mueve la cámara si el círculo ya no entra en lo que se ve', () => {
    const { rerender } = render(<Mapa {...propiedades} />);
    const mapa = mapas.instancias[0]!;
    cargar(mapa);
    const encuadres = mapa.fitBounds.mock.calls.length;

    mapas.enVista.valor = true;
    rerender(<Mapa {...propiedades} radioMetros={350} />);
    expect(mapa.fitBounds.mock.calls.length).toBe(encuadres);

    mapas.enVista.valor = false;
    rerender(<Mapa {...propiedades} radioMetros={500} />);
    expect(mapa.fitBounds.mock.calls.length).toBe(encuadres + 1);
  });

  it('antes de que cargue el estilo, un cambio de radio no rompe nada y el círculo nace con el radio vigente', () => {
    const { rerender } = render(<Mapa {...propiedades} />);
    rerender(<Mapa {...propiedades} radioMetros={500} />); // el mapa todavía no cargó
    const mapa = mapas.instancias[0]!;
    expect(mapa.fuente.setData).not.toHaveBeenCalled();
    expect(mapas.instancias).toHaveLength(1);
    cargar(mapa);
    const circulo = mapa.fuente.setData.mock.calls[0]![0] as { geometry: { coordinates: [number, number][][] } };
    expect(distanciaM(punto, { lat: circulo.geometry.coordinates[0]![0]![1], lon: circulo.geometry.coordinates[0]![0]![0] })).toBeCloseTo(500, 1);
  });

  it('elegir otro lugar mueve el marcador sin recrear el mapa ni el marcador', () => {
    const { rerender } = render(<Mapa {...propiedades} />);
    const mapa = mapas.instancias[0]!;
    cargar(mapa);
    const marcador = mapas.marcadores[0]!;
    rerender(<Mapa {...propiedades} punto={{ lat: -34.6, lon: -58.4 }} origen="mapa" />);
    expect(mapas.instancias).toHaveLength(1);
    expect(mapas.marcadores.filter((m) => m.element.getAttribute('aria-label') === 'El lugar elegido')).toHaveLength(1);
    expect(marcador.lngLat).toEqual([-58.4, -34.6]);
    expect(marcador.remove).not.toHaveBeenCalled();
  });

  it('una búsqueda encuadra el círculo con animación', () => {
    const { rerender } = render(<Mapa {...propiedades} punto={null} estacion={undefined} />);
    const mapa = mapas.instancias[0]!;
    cargar(mapa);
    mapa.fitBounds.mockClear();
    rerender(<Mapa {...propiedades} origen="busqueda" />);
    expect(mapa.fitBounds).toHaveBeenCalledOnce();
    expect(mapa.fitBounds.mock.calls[0]![1]).toMatchObject({ duration: 700, maxZoom: 17 });
  });

  it('un clic no mueve la cámara si el punto se ve y ya hay zoom de barrio', () => {
    const { rerender } = render(<Mapa {...propiedades} punto={null} estacion={undefined} />);
    const mapa = mapas.instancias[0]!;
    cargar(mapa);
    mapa.fitBounds.mockClear();
    mapa.zoom = 15;
    rerender(<Mapa {...propiedades} origen="mapa" />);
    expect(mapa.fitBounds).not.toHaveBeenCalled();
    expect(mapa.easeTo).not.toHaveBeenCalled();
  });

  it('un clic con el mapa muy alejado acerca a un zoom de barrio', () => {
    const { rerender } = render(<Mapa {...propiedades} punto={null} estacion={undefined} />);
    const mapa = mapas.instancias[0]!;
    cargar(mapa);
    mapa.zoom = 11;
    rerender(<Mapa {...propiedades} origen="mapa" />);
    expect(mapa.easeTo).toHaveBeenCalledWith(expect.objectContaining({ zoom: 14.5 }));
  });

  it('un lugar elegido que queda fuera de lo que se ve (un enlace, atrás) centra el mapa sin cambiar el zoom', () => {
    const { rerender } = render(<Mapa {...propiedades} punto={null} estacion={undefined} />);
    const mapa = mapas.instancias[0]!;
    cargar(mapa);
    mapa.zoom = 16;
    mapas.enVista.valor = false;
    rerender(<Mapa {...propiedades} origen="mapa" />);
    expect(mapa.easeTo).toHaveBeenCalledOnce();
    expect(mapa.easeTo.mock.calls[0]![0]).not.toHaveProperty('zoom');
  });

  it('limpiar la selección saca los marcadores y vacía el círculo', () => {
    const { rerender } = render(<Mapa {...propiedades} />);
    const mapa = mapas.instancias[0]!;
    cargar(mapa);
    const viejos = [...mapas.marcadores];
    rerender(<Mapa {...propiedades} punto={null} estacion={undefined} />);
    for (const m of viejos) expect(m.remove).toHaveBeenCalledOnce();
    expect(mapa.fuente.setData).toHaveBeenLastCalledWith({ type: 'FeatureCollection', features: [] });
    expect(mapas.instancias).toHaveLength(1);
  });

  it('la estación se cambia sin recrear el mapa cuando cambia el informe', () => {
    const { rerender } = render(<Mapa {...propiedades} />);
    cargar(mapas.instancias[0]!);
    const primera = mapas.marcadores[1]!;
    rerender(<Mapa {...propiedades} estacion={{ ...estacion, nombre: 'Callao', linea: 'B', punto: { lat: -34.6, lon: -58.39 } }} />);
    expect(primera.remove).toHaveBeenCalledOnce();
    expect(mapas.marcadores.at(-1)!.element.getAttribute('aria-label')).toBe('Estación Callao, línea B');
    expect(mapas.instancias).toHaveLength(1);
  });
});

describe('Mapa: ciclo de vida y fallas', () => {
  it('cambiar el tema recrea el mapa, conserva lo que se estaba mirando y limpia el anterior (mapa y marcadores)', () => {
    const { rerender } = render(<Mapa {...propiedades} />);
    const primero = mapas.instancias[0]!;
    cargar(primero);
    act(() => {
      primero.centro = { lng: -58.5, lat: -34.65 };
      primero.zoom = 13;
      emitir(primero, 'moveend');
    });
    const marcadoresViejos = [...mapas.marcadores];
    rerender(<Mapa {...propiedades} tema="oscuro" />);
    expect(mapas.instancias).toHaveLength(2);
    expect(primero.remove).toHaveBeenCalledOnce();
    for (const m of marcadoresViejos) expect(m.remove).toHaveBeenCalledOnce();
    expect(mapas.instancias[1]!.opciones['center']).toEqual([-58.5, -34.65]);
    expect(mapas.instancias[1]!.opciones['zoom']).toBe(13);
  });

  it('cambiar el tema recrea el mapa y vuelve a poner el aro del comercio elegido (se lo llevaba junto con el mapa viejo)', () => {
    const enfocado: Lugar = { id: 'x', categoria: 'farmacias', nombre: 'Farmacia Uno', punto: { lat: -34.6, lon: -58.39 }, distanciaMetros: 50 };
    const { rerender } = render(<Mapa {...propiedades} enfocado={enfocado} />);
    cargar(mapas.instancias[0]!);
    const aros = (): number => mapas.marcadores.filter((m) => m.element.getAttribute('aria-label')?.startsWith('Lugar seleccionado')).length;
    expect(aros()).toBe(1);
    rerender(<Mapa {...propiedades} tema="oscuro" enfocado={enfocado} />);
    expect(mapas.instancias).toHaveLength(2);
    expect(aros()).toBe(2); // el viejo se sacó con el mapa y el nuevo ya está puesto
    expect(mapas.marcadores.filter((m) => m.element.getAttribute('aria-label')?.startsWith('Lugar seleccionado')).at(-1)!.remove).not.toHaveBeenCalled();
  });

  it('al desmontar no deja el mapa ni los marcadores vivos', () => {
    const { unmount } = render(<Mapa {...propiedades} />);
    unmount();
    expect(mapas.instancias[0]!.remove).toHaveBeenCalledOnce();
    for (const m of mapas.marcadores) expect(m.remove).toHaveBeenCalledOnce();
  });

  it('un tile que no llega NO reemplaza el mapa por texto', () => {
    render(<Mapa {...propiedades} />);
    act(() => emitir(mapas.instancias[0]!, 'error', { sourceId: 'openmaptiles', error: new Error('Failed to fetch') }));
    expect(screen.queryByText(/No pudimos dibujar el mapa/)).not.toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Mapa de prueba' })).toBeVisible();
  });

  it('si no carga el estilo base, muestra la alternativa en texto y se recupera al cambiar de tema', () => {
    const { rerender } = render(<Mapa {...propiedades} />);
    act(() => emitir(mapas.instancias[0]!, 'error', { error: new Error('Failed to fetch') }));
    expect(screen.getByText(/No pudimos dibujar el mapa/)).toBeInTheDocument();
    expect(screen.getByText(/Podés buscar una dirección igual/)).toBeInTheDocument();
    expect(screen.getByLabelText('Mapa de prueba')).not.toBeVisible();

    rerender(<Mapa {...propiedades} tema="oscuro" />); // el contenedor sigue en el DOM: el efecto puede volver a crear el mapa
    expect(mapas.instancias).toHaveLength(2);
    expect(screen.queryByText(/No pudimos dibujar el mapa/)).not.toBeInTheDocument();
  });

  it('sin WebGL muestra la alternativa en texto en lugar de romper', () => {
    mapas.falla.valor = true;
    render(<Mapa {...propiedades} />);
    expect(screen.getByText(/No pudimos dibujar el mapa/)).toBeInTheDocument();
  });
});

describe('MapaCargable', () => {
  it('mientras baja el chunk ocupa el lugar del mapa, y después se ve el mapa', async () => {
    render(<MapaCargable {...propiedades} />);
    expect(screen.getByRole('status')).toHaveTextContent('Cargando el mapa');
    expect(screen.getByRole('status')).toHaveTextContent('-34.60394, -58.38422');
    expect(screen.getByRole('status')).toHaveClass('h-full');
    expect(await screen.findByRole('region', { name: 'Mapa de prueba' })).toBeInTheDocument();
  });

  it('si el mapa se rompe al dibujarse, el resto de la pantalla sigue en pie y hay un botón para reintentar', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    // Una estación sin punto hace que el componente lance al dibujarse (un dato inesperado en medio del render).
    const mapaRoto = { ...propiedades, estacion: { ...estacion, punto: undefined as never } };
    render(
      <div>
        <p>El informe sigue acá</p>
        <MapaCargable {...mapaRoto} />
      </div>,
    );
    const aviso = await screen.findByText(/No pudimos cargar el mapa/);
    expect(aviso).toHaveTextContent('Podés buscar una dirección igual');
    expect(aviso).toHaveTextContent('-34.60394, -58.38422');
    expect(screen.getByText('El informe sigue acá')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reintentar el mapa' })).toBeInTheDocument();
  });
});
