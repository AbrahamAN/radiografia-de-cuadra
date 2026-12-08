import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { distanciaM } from '../src/lib/geo';

// MapLibre necesita WebGL, que jsdom no tiene: se lo reemplaza por un doble que registra lo que el componente le pide.
const mapas = vi.hoisted(() => {
  const instancias: {
    opciones: Record<string, unknown>;
    manejadores: Record<string, ((e?: unknown) => void)[]>;
    fuente: { setData: ReturnType<typeof vi.fn> };
    remove: ReturnType<typeof vi.fn>;
    fitBounds: ReturnType<typeof vi.fn>;
    estiloCargado: boolean;
  }[] = [];
  const marcadores: { element: HTMLElement; remove: ReturnType<typeof vi.fn> }[] = [];
  return { instancias, marcadores, falla: { valor: false } };
});

vi.mock('maplibre-gl', () => {
  class MapaFalso {
    manejadores: Record<string, ((e?: unknown) => void)[]> = {};
    fuente = { setData: vi.fn() };
    remove = vi.fn();
    fitBounds = vi.fn();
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
    getSource() {
      return this.fuente;
    }
    isStyleLoaded() {
      return this.estiloCargado;
    }
  }
  class MarcadorFalso {
    element: HTMLElement;
    remove = vi.fn();
    constructor(o: { element: HTMLElement }) {
      this.element = o.element;
      mapas.marcadores.push(this as never);
    }
    setLngLat() {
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
  }
  return { Map: MapaFalso, Marker: MarcadorFalso, LngLatBounds: LimitesFalsos, setWorkerUrl: vi.fn() };
});

import Mapa from '../src/componentes/Mapa';
import { MapaCargable } from '../src/componentes/MapaCargable';

const centro = { lat: -34.603939, lon: -58.384222 };
const estacion = { nombre: 'Tribunales - Teatro Colón', linea: 'D', distanciaMetros: 275, punto: { lat: -34.6016, lon: -58.3855 } };
const emitir = (m: (typeof mapas.instancias)[number], evento: string, dato?: unknown): void => {
  for (const cb of m.manejadores[evento] ?? []) cb(dato);
};
const propiedades = { centro, radioMetros: 300, estacion, tema: 'claro' as const, descripcion: 'Mapa de prueba' };

beforeEach(() => {
  mapas.instancias.length = 0;
  mapas.marcadores.length = 0;
  mapas.falla.valor = false;
});

describe('Mapa', () => {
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

  it('se crea con el estilo del tema y NO agrega una atribución propia (la trae el estilo)', () => {
    render(<Mapa {...propiedades} tema="oscuro" />);
    expect(mapas.instancias[0]!.opciones['style']).toBe('https://tiles.openfreemap.org/styles/dark');
    expect(mapas.instancias[0]!.opciones).not.toHaveProperty('attributionControl');
  });

  it('cambiar el radio NO recrea el mapa: solo actualiza el círculo y el encuadre', () => {
    const { rerender } = render(<Mapa {...propiedades} />);
    const mapa = mapas.instancias[0]!;
    act(() => {
      mapa.estiloCargado = true;
      emitir(mapa, 'load');
    });
    const encuadres = mapa.fitBounds.mock.calls.length;

    rerender(<Mapa {...propiedades} radioMetros={450} />);
    expect(mapas.instancias).toHaveLength(1); // no se destruyó el contexto WebGL ni se pidió el estilo de nuevo
    expect(mapa.remove).not.toHaveBeenCalled();
    expect(mapa.fuente.setData).toHaveBeenCalledOnce();
    const circulo = mapa.fuente.setData.mock.calls[0]![0] as { geometry: { coordinates: [number, number][][] } };
    for (const [lon, lat] of circulo.geometry.coordinates[0]!) expect(distanciaM(centro, { lat, lon })).toBeCloseTo(450, 1);
    expect(mapa.fitBounds.mock.calls.length).toBe(encuadres + 1);
  });

  it('antes de que cargue el estilo, un cambio de radio no rompe nada y el círculo nace con el radio vigente', () => {
    const { rerender } = render(<Mapa {...propiedades} />);
    rerender(<Mapa {...propiedades} radioMetros={500} />); // el mapa todavía no cargó
    const mapa = mapas.instancias[0]!;
    expect(mapa.fuente.setData).not.toHaveBeenCalled();
    expect(mapas.instancias).toHaveLength(1);
  });

  it('cambiar el tema o la dirección sí recrea el mapa, y limpia el anterior (mapa y marcadores)', () => {
    const { rerender } = render(<Mapa {...propiedades} />);
    const primero = mapas.instancias[0]!;
    const marcadoresViejos = [...mapas.marcadores];
    rerender(<Mapa {...propiedades} tema="oscuro" />);
    expect(mapas.instancias).toHaveLength(2);
    expect(primero.remove).toHaveBeenCalledOnce();
    for (const m of marcadoresViejos) expect(m.remove).toHaveBeenCalledOnce();
    rerender(<Mapa {...propiedades} tema="oscuro" centro={{ lat: -34.6, lon: -58.4 }} />);
    expect(mapas.instancias).toHaveLength(3);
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
    expect(screen.getByText(/No pudimos dibujar el mapa/)).toHaveTextContent('-34.60394, -58.38422');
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
  it('mientras baja el chunk muestra las coordenadas, y después el mapa', async () => {
    render(<MapaCargable {...propiedades} />);
    expect(screen.getByRole('status')).toHaveTextContent('Cargando el mapa');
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
    expect(await screen.findByText(/No pudimos cargar el mapa/)).toHaveTextContent('-34.60394, -58.38422');
    expect(screen.getByText('El informe sigue acá')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reintentar el mapa' })).toBeInTheDocument();
  });
});
