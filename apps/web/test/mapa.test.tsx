import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { distanciaM } from '../src/lib/geo';

// MapLibre necesita WebGL, que jsdom no tiene: se lo reemplaza por un doble que registra lo que el componente le pide.
const mapas = vi.hoisted(() => {
  interface Instancia {
    opciones: Record<string, unknown>;
    manejadores: Record<string, ((e?: unknown) => void)[]>;
    fuente: { setData: ReturnType<typeof vi.fn> };
    remove: ReturnType<typeof vi.fn>;
    fitBounds: ReturnType<typeof vi.fn>;
    easeTo: ReturnType<typeof vi.fn>;
    addControl: ReturnType<typeof vi.fn>;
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
  };
});

vi.mock('maplibre-gl', () => {
  class MapaFalso {
    manejadores: Record<string, ((e?: unknown) => void)[]> = {};
    fuente = { setData: vi.fn() };
    remove = vi.fn();
    fitBounds = vi.fn();
    easeTo = vi.fn();
    addControl = vi.fn();
    zoom = 10.5;
    centro = { lng: -58.44, lat: -34.61 };
    estiloCargado = false;
    opciones: Record<string, unknown>;
    constructor(opciones: Record<string, unknown>) {
      if (mapas.falla.valor) throw new Error('WebGL no disponible');
      this.opciones = opciones;
      mapas.instancias.push(this as never);
    }
    on(evento: string, cb: (e?: unknown) => void) {
      (this.manejadores[evento] ??= []).push(cb);
    }
    addSource() {}
    addLayer() {}
    getSource(id: string) {
      // Hasta que carga el estilo, MapLibre no tiene fuentes: getSource devuelve undefined.
      return id === 'radio' && this.estiloCargado ? this.fuente : undefined;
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
    getBounds() {
      return { contains: () => mapas.enVista.valor };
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

import Mapa, { type MapaProps } from '../src/componentes/Mapa';
import { MapaCargable } from '../src/componentes/MapaCargable';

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

beforeEach(() => {
  mapas.instancias.length = 0;
  mapas.marcadores.length = 0;
  mapas.falla.valor = false;
  mapas.enVista.valor = true;
});

describe('Mapa: lo que se dibuja', () => {
  it('es una región con nombre (no role="img", que no puede contener controles) y sus marcadores son imágenes con nombre', () => {
    render(<Mapa {...propiedades} />);
    expect(screen.getByRole('region', { name: 'Mapa de prueba' })).toBeInTheDocument();
    expect(screen.queryByRole('img', { name: 'Mapa de prueba' })).not.toBeInTheDocument();
    const rotulos = mapas.marcadores.map((m) => [m.element.getAttribute('role'), m.element.getAttribute('aria-label')]);
    expect(rotulos).toEqual([
      ['img', 'La dirección'],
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

  it('sin lugar elegido muestra la Ciudad entera, sin marcadores ni círculo, y una indicación para tocar el mapa', () => {
    render(<Mapa {...propiedades} punto={null} estacion={undefined} onElegir={() => undefined} />);
    const mapa = mapas.instancias[0]!;
    expect(mapas.marcadores).toHaveLength(0);
    expect(mapa.fitBounds).toHaveBeenCalledOnce(); // el encuadre de la Ciudad
    cargar(mapa);
    expect(mapa.fuente.setData).toHaveBeenCalledWith({ type: 'FeatureCollection', features: [] });
    expect(screen.getByText(/Tocá el mapa para ver el informe/)).toBeInTheDocument();
  });

  it('con un lugar elegido no muestra la indicación y nace encuadrado en el círculo, sin animación', () => {
    render(<Mapa {...propiedades} />);
    expect(screen.queryByText(/Tocá el mapa/)).not.toBeInTheDocument();
    const mapa = mapas.instancias[0]!;
    expect(mapa.fitBounds).toHaveBeenCalledOnce();
    expect(mapa.fitBounds.mock.calls[0]![1]).toMatchObject({ duration: 0 });
    cargar(mapa);
    const circulo = mapa.fuente.setData.mock.calls[0]![0] as { geometry: { coordinates: [number, number][][] } };
    for (const [lon, lat] of circulo.geometry.coordinates[0]!) expect(distanciaM(punto, { lat, lon })).toBeCloseTo(300, 1);
  });
});

describe('Mapa: elegir un lugar', () => {
  it('un clic en el mapa elige ese punto', () => {
    const onElegir = vi.fn();
    render(<Mapa {...propiedades} punto={null} onElegir={onElegir} />);
    act(() => emitir(mapas.instancias[0]!, 'click', { lngLat: { lat: -34.6, lng: -58.4 } }));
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

  it('el botón "Elegir el centro del mapa" elige el centro de lo que se está viendo (la alternativa para teclado y para el dedo)', async () => {
    const onElegir = vi.fn();
    render(<Mapa {...propiedades} punto={null} onElegir={onElegir} />);
    mapas.instancias[0]!.centro = { lng: -58.45, lat: -34.62 };
    await userEvent.setup().click(screen.getByRole('button', { name: 'Elegir el centro del mapa' }));
    expect(onElegir).toHaveBeenCalledWith({ lat: -34.62, lon: -58.45 });
  });

  it('sin onElegir no hay botón', () => {
    render(<Mapa {...propiedades} />);
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('los manejadores usan siempre el onElegir más reciente (el mapa se crea una sola vez)', () => {
    const viejo = vi.fn();
    const nuevo = vi.fn();
    const { rerender } = render(<Mapa {...propiedades} punto={null} onElegir={viejo} />);
    rerender(<Mapa {...propiedades} punto={null} onElegir={nuevo} />);
    act(() => emitir(mapas.instancias[0]!, 'click', { lngLat: { lat: -34.6, lng: -58.4 } }));
    expect(viejo).not.toHaveBeenCalled();
    expect(nuevo).toHaveBeenCalledOnce();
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
    expect(mapas.marcadores.filter((m) => m.element.getAttribute('aria-label') === 'La dirección')).toHaveLength(1);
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
    expect(screen.queryByRole('button', { name: 'Elegir el centro del mapa' })).not.toBeInTheDocument();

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
