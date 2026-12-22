import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { tituloDeDireccion } from '../src/lib/formato';
import Explorador from '../src/paginas/Explorador';
import SistemaDeDiseno from '../src/paginas/SistemaDeDiseno';
import { alertaConTexto, informeReal, NOMBRES_DE_EJEMPLOS, PROHIBIDAS, respuestaJson } from './ayudas';

// El mapa real necesita WebGL: en jsdom se reemplaza por un doble. El mapa verdadero se prueba en Playwright.
vi.mock('../src/componentes/MapaCargable', () => ({
  MapaCargable: (p: {
    radioMetros: number;
    descripcion: string;
    punto: { lat: number; lon: number } | null;
    origen: string;
    onElegir: (punto: { lat: number; lon: number }) => void;
  }) => (
    <div data-testid="mapa" data-radio={p.radioMetros} data-punto={p.punto ? `${p.punto.lat},${p.punto.lon}` : ''} data-origen={p.origen}>
      {p.descripcion}
      <button onClick={() => p.onElegir({ lat: -34.603712, lon: -58.381559 })}>clic en el obelisco</button>
      <button onClick={() => p.onElegir({ lat: -34.9, lon: -58.4 })}>clic fuera de la Ciudad</button>
    </div>
  ),
}));

function Ubicacion() {
  const l = useLocation();
  // No es un <output>: ese elemento tiene rol "status" y se confundiría con el aviso de carga.
  return <div data-testid="ubicacion">{`${l.pathname}${l.search}`}</div>;
}

function verPantalla(url: string) {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route path="/" element={<Explorador />} />
      </Routes>
      <Ubicacion />
    </MemoryRouter>,
  );
}

const textoVisible = (): string => document.body.textContent ?? '';
const ubicacion = (): string => screen.getByTestId('ubicacion').textContent ?? '';

let fetchSimulado: ReturnType<typeof vi.fn>;
beforeEach(() => {
  fetchSimulado = vi.fn();
  vi.stubGlobal('fetch', fetchSimulado);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('Pantalla inicial', () => {
  it('explica qué es y qué no es, tiene el mapa de la Ciudad desde el primer momento y ofrece los seis ejemplos como enlaces', () => {
    verPantalla('/');
    expect(screen.getByRole('heading', { level: 1, name: 'Radiografía de la cuadra' })).toBeInTheDocument();
    expect(textoVisible()).toContain('conteos de datos abiertos');
    expect(textoVisible()).toContain('No son una calificación de seguridad');
    const enlaces = within(screen.getByRole('region', { name: /ejemplo/i })).getAllByRole('link');
    expect(enlaces).toHaveLength(6);
    expect(enlaces[0]).toHaveAttribute('href', '/?direccion=Av.+Corrientes+1234');
    // El mapa está sin lugar elegido y todavía no se pidió ningún informe.
    expect(screen.getByTestId('mapa')).toHaveAttribute('data-punto', '');
    expect(fetchSimulado).not.toHaveBeenCalled();
  });

  it('buscar una dirección pone la dirección en la URL y el mapa encuadra el círculo', async () => {
    fetchSimulado.mockResolvedValue(respuestaJson(informeReal()));
    verPantalla('/');
    await userEvent.setup().type(screen.getByLabelText(/Dirección en la Ciudad/), 'Santa Fe 3200{Enter}');
    expect(ubicacion()).toBe('/?direccion=Santa+Fe+3200&radio=300');
    await screen.findByRole('region', { name: 'Delitos registrados' });
    expect(screen.getByTestId('mapa')).toHaveAttribute('data-origen', 'busqueda');
    expect(screen.getByTestId('mapa')).toHaveAttribute('data-punto', `${informeReal().centro.lat},${informeReal().centro.lon}`);
  });

  it('tocar el mapa pide el informe de ese punto (redondeado) y pone el lugar en la URL', async () => {
    fetchSimulado.mockResolvedValue(respuestaJson({ ...informeReal(), direccion: 'Punto elegido en el mapa (-34.60371, -58.38156)' }));
    verPantalla('/');
    await userEvent.setup().click(screen.getByRole('button', { name: 'clic en el obelisco' }));
    expect(ubicacion()).toBe('/?lat=-34.60371&lon=-58.38156&radio=300');
    expect(await screen.findByRole('heading', { level: 1, name: 'Lugar elegido en el mapa' })).toBeInTheDocument();
    expect(fetchSimulado.mock.calls[0]![0]).toContain('lat=-34.60371&lon=-58.38156&radio=300');
    expect(fetchSimulado.mock.calls[0]![0]).not.toContain('direccion=');
    expect(screen.getByTestId('mapa')).toHaveAttribute('data-punto', '-34.60371,-58.38156');
    expect(screen.getByTestId('mapa')).toHaveAttribute('data-origen', 'mapa');
    expect(await screen.findByRole('region', { name: 'Delitos registrados' })).toBeInTheDocument();
  });

  it('tocar fuera del contorno de la Ciudad avisa y NO pide nada a la API', async () => {
    verPantalla('/');
    await userEvent.setup().click(screen.getByRole('button', { name: 'clic fuera de la Ciudad' }));
    expect(screen.getByRole('status')).toHaveTextContent('fuera de la Ciudad');
    expect(fetchSimulado).not.toHaveBeenCalled();
    expect(ubicacion()).toBe('/');
  });

  it('un enlace con un lugar (lat y lon) pide por punto y muestra las coordenadas', async () => {
    fetchSimulado.mockResolvedValue(respuestaJson(informeReal()));
    verPantalla('/?lat=-34.6037&lon=-58.3816&radio=200');
    await screen.findByRole('region', { name: 'Delitos registrados' });
    expect(fetchSimulado.mock.calls[0]![0]).toContain('lat=-34.6037&lon=-58.3816&radio=200');
    expect(screen.getByText(/-34\.60370, -58\.38160 · Radio de 200 metros/)).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: '200 m' })).toBeChecked();
  });

  it.each(['?lat=abc&lon=-58.38', '?lat=-34.6', '?lat=1e1&lon=2', '?lon=-58.4'])('un lugar inválido en la URL (%s) avisa y no pide nada', async (consulta) => {
    verPantalla(`/${consulta}`);
    expect(await alertaConTexto(/no es válido/)).toBeInTheDocument();
    expect(fetchSimulado).not.toHaveBeenCalled();
  });

  it('"Volver a ver toda la Ciudad" limpia la selección', async () => {
    fetchSimulado.mockResolvedValue(respuestaJson(informeReal()));
    verPantalla('/?direccion=Av.+Corrientes+1234');
    await screen.findByRole('region', { name: 'Delitos registrados' });
    await userEvent.setup().click(screen.getByRole('link', { name: 'Volver a ver toda la Ciudad' }));
    expect(ubicacion()).toBe('/');
    expect(screen.queryByRole('region', { name: 'Delitos registrados' })).not.toBeInTheDocument();
  });
});

describe('Informe: datos reales', () => {
  it.each(NOMBRES_DE_EJEMPLOS)('%s: muestra el título, las cuatro tarjetas y las frases del dominio sin tocarlas', async (nombre) => {
    const informe = informeReal(nombre);
    fetchSimulado.mockResolvedValue(respuestaJson(informe));
    verPantalla(`/?direccion=${encodeURIComponent(informe.direccion)}`);

    expect(await screen.findByRole('heading', { level: 1, name: tituloDeDireccion(informe.direccion) })).toBeInTheDocument();
    for (const titulo of ['Delitos registrados', 'Reclamos por ruido', 'Anegamiento (relevamiento de 2019)', 'Subte más cercano']) {
      expect(screen.getByRole('region', { name: titulo })).toBeInTheDocument();
    }
    const { delitos, ruido, inundaciones, subte } = informe.indicadores;
    for (const frase of [...delitos.texto, ...ruido.texto, ...inundaciones.texto, ...subte.texto]) {
      expect(textoVisible()).toContain(frase);
    }
    expect(textoVisible()).toContain(informe.atribucion);
    expect(screen.getByTestId('mapa')).toHaveAttribute('data-radio', '300');
  });

  it.each(NOMBRES_DE_EJEMPLOS)('%s: ninguna frase prohibida ni ningún código de la API a la vista', async (nombre) => {
    const informe = informeReal(nombre);
    fetchSimulado.mockResolvedValue(respuestaJson(informe));
    verPantalla(`/?direccion=${encodeURIComponent(informe.direccion)}`);
    await screen.findByRole('region', { name: 'Subte más cercano' });
    for (const [nombreFrase, regex] of PROHIBIDAS) expect(textoVisible(), nombreFrase).not.toMatch(regex);
    expect(textoVisible()).not.toMatch(/[A-Z]{3,}_[A-Z_]{3,}/);
  });

  it('el radio cortado por el límite se explica en lenguaje claro (Av. Don Pedro de Mendoza 1500)', async () => {
    fetchSimulado.mockResolvedValue(respuestaJson(informeReal('informe-av-don-pedro-de-mendoza-1500.json')));
    verPantalla('/?direccion=Av.+Don+Pedro+de+Mendoza+1500');
    await screen.findByRole('region', { name: 'Subte más cercano' });
    expect(textoVisible()).toContain('Radio cortado por el límite de la Ciudad');
  });

  it('una zona con 0 reclamos no califica ni usa la palabra "alto"', async () => {
    fetchSimulado.mockResolvedValue(respuestaJson(informeReal('informe-av-castanares-4000.json')));
    verPantalla('/?direccion=Av.+Castañares+4000');
    const ruido = await screen.findByRole('region', { name: 'Reclamos por ruido' });
    expect(within(ruido).getByText('También tiene 0')).toBeInTheDocument();
    expect(within(ruido).queryByText(/Menos reclamos/)).not.toBeInTheDocument();
  });

  it('pide a la API con el radio de la URL', async () => {
    fetchSimulado.mockResolvedValue(respuestaJson(informeReal()));
    verPantalla('/?direccion=Av.+Corrientes+1234&radio=450');
    await screen.findByRole('region', { name: 'Subte más cercano' });
    expect(fetchSimulado.mock.calls[0]![0]).toContain('radio=450');
    expect(screen.getByRole('radio', { name: '450 m' })).toBeChecked();
  });
});

describe('Informe: estados', () => {
  it('mientras carga muestra el esqueleto y lo anuncia; a los 4 s avisa que el servidor puede estar despertando', async () => {
    vi.useFakeTimers();
    fetchSimulado.mockReturnValue(new Promise(() => undefined));
    verPantalla('/?direccion=Santa+Fe+3200');
    expect(screen.getByRole('status')).toHaveTextContent('Buscando el informe…');
    await act(() => vi.advanceTimersByTimeAsync(4_100));
    expect(screen.getByRole('status')).toHaveTextContent('despertando');
  });

  it('sin dirección ni lugar en la URL no pide nada y muestra la introducción', () => {
    verPantalla('/');
    expect(fetchSimulado).not.toHaveBeenCalled();
    expect(screen.queryByRole('region', { name: 'Delitos registrados' })).not.toBeInTheDocument();
  });

  it.each([
    [404, 'DIRECCION_NO_ENCONTRADA', 'No encontramos esa dirección'],
    [422, 'DIRECCION_FUERA_DE_CABA', 'Esa dirección no está en la Ciudad de Buenos Aires'],
    [503, 'GEOCODIFICADOR_NO_DISPONIBLE', 'El servicio de direcciones no responde'],
    [500, 'ERROR_INTERNO', 'No pudimos conectar con el servidor'],
  ])('un %i (%s) muestra "%s" y ningún informe', async (estado, codigo, titulo) => {
    fetchSimulado.mockResolvedValue(respuestaJson({ codigo, mensaje: 'x' }, { status: estado }));
    verPantalla('/?direccion=Algo+1');
    expect(await alertaConTexto(titulo)).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Delitos registrados' })).not.toBeInTheDocument();
    expect(textoVisible()).not.toContain(codigo);
  });

  it('Reintentar vuelve a pedir y, si esta vez anda, muestra el informe', async () => {
    fetchSimulado
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockResolvedValue(respuestaJson(informeReal()));
    verPantalla('/?direccion=Av.+Corrientes+1234');
    const alerta = await alertaConTexto('No pudimos conectar con el servidor');
    expect(alerta).toBeInTheDocument();
    // El botón está al lado de la alerta, no adentro (la cuenta regresiva no debe releerse cada segundo).
    await userEvent.setup().click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByRole('region', { name: 'Delitos registrados' })).toBeInTheDocument();
    expect(fetchSimulado).toHaveBeenCalledTimes(2);
  });

  it('un 429 con Retry-After muestra la cuenta regresiva con ese valor', async () => {
    fetchSimulado.mockResolvedValue(
      respuestaJson({ codigo: 'LIMITE_DE_USO_EXCEDIDO', mensaje: 'x' }, { status: 429, headers: { 'retry-after': '37' } }),
    );
    verPantalla('/?direccion=Santa+Fe+1');
    expect(await screen.findByRole('button', { name: /Probar de nuevo en 37 s/ })).toBeDisabled();
  });
});

describe('Informe: el radio', () => {
  it.each(['abc', '275', '1000', '-300', '300.5', ''])('el radio %j de la URL se normaliza a 300 con replace antes de pedir', async (radio) => {
    fetchSimulado.mockResolvedValue(respuestaJson(informeReal()));
    verPantalla(`/?direccion=Av.+Corrientes+1234&radio=${encodeURIComponent(radio)}`);
    await screen.findByRole('region', { name: 'Subte más cercano' });
    await waitFor(() => expect(ubicacion()).toContain('radio=300'));
    for (const [url] of fetchSimulado.mock.calls) expect(url).toContain('radio=300');
  });

  it('cambiar el radio mantiene el informe anterior atenuado (aria-busy), conserva el foco y recién a los 300 ms pide el nuevo', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const usuario = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    fetchSimulado.mockResolvedValueOnce(respuestaJson(informeReal()));
    verPantalla('/?direccion=Av.+Corrientes+1234');
    await screen.findByRole('region', { name: 'Delitos registrados' });
    expect(fetchSimulado).toHaveBeenCalledTimes(1);

    let resolver!: (r: Response) => void;
    fetchSimulado.mockReturnValueOnce(new Promise<Response>((r) => (resolver = r)));
    const radio400 = screen.getByRole('radio', { name: '400 m' });
    await usuario.click(radio400);
    expect(radio400).toHaveFocus();
    expect(fetchSimulado).toHaveBeenCalledTimes(1); // todavía esperando los 300 ms

    await act(() => vi.advanceTimersByTimeAsync(350));
    expect(fetchSimulado).toHaveBeenCalledTimes(2);
    expect(fetchSimulado.mock.calls[1]![0]).toContain('radio=400');
    expect(ubicacion()).toContain('radio=400');

    // Mientras llega la respuesta, el informe anterior sigue ahí, atenuado y marcado como ocupado.
    const tarjeta = screen.getByRole('region', { name: 'Delitos registrados' });
    expect(tarjeta.closest('[aria-busy]')).toHaveAttribute('aria-busy', 'true');
    expect(screen.queryByText('Buscando el informe…')).not.toBeInTheDocument();
    expect(radio400).toHaveFocus();

    // El círculo del mapa sigue al selector al instante, sin esperar la respuesta.
    expect(screen.getByTestId('mapa')).toHaveAttribute('data-radio', '400');
    resolver(respuestaJson({ ...informeReal(), radioMetros: 400 }));
    await waitFor(() => expect(screen.getAllByText(/dentro de 400 m/).length).toBeGreaterThan(0));
    expect(screen.getByRole('region', { name: 'Delitos registrados' }).closest('[aria-busy]')).toHaveAttribute('aria-busy', 'false');
  });

  it('varios cambios seguidos de radio hacen un solo pedido (el último): cuidan el límite de 20 por minuto', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const usuario = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    fetchSimulado.mockResolvedValue(respuestaJson(informeReal()));
    verPantalla('/?direccion=Av.+Corrientes+1234');
    await screen.findByRole('region', { name: 'Delitos registrados' });
    await usuario.click(screen.getByRole('radio', { name: '150 m' }));
    await usuario.click(screen.getByRole('radio', { name: '250 m' }));
    await usuario.click(screen.getByRole('radio', { name: '500 m' }));
    await act(() => vi.advanceTimersByTimeAsync(400));
    expect(fetchSimulado).toHaveBeenCalledTimes(2);
    expect(fetchSimulado.mock.calls[1]![0]).toContain('radio=500');
  });

  it('un pedido viejo que llega tarde no pisa al nuevo', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const usuario = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    let resolverViejo!: (r: Response) => void;
    fetchSimulado.mockReturnValueOnce(new Promise<Response>((r) => (resolverViejo = r)));
    verPantalla('/?direccion=Av.+Corrientes+1234&radio=200');
    fetchSimulado.mockResolvedValueOnce(respuestaJson({ ...informeReal(), radioMetros: 500 }));
    await usuario.click(screen.getByRole('radio', { name: '500 m' }));
    await act(() => vi.advanceTimersByTimeAsync(400));
    await waitFor(() => expect(screen.getAllByText(/dentro de 500 m/).length).toBeGreaterThan(0));
    // La respuesta del pedido cancelado llega recién ahora y se ignora.
    await act(async () => resolverViejo(respuestaJson({ ...informeReal(), radioMetros: 200 })));
    expect(screen.getAllByText(/dentro de 500 m/).length).toBeGreaterThan(0);
    expect(screen.queryByText(/dentro de 200 m/)).not.toBeInTheDocument();
  });

  it('el botón atrás de la URL cambia también el selector', async () => {
    fetchSimulado.mockResolvedValue(respuestaJson(informeReal()));
    verPantalla('/?direccion=Av.+Corrientes+1234&radio=350');
    await screen.findByRole('region', { name: 'Delitos registrados' });
    expect(screen.getByRole('radio', { name: '350 m' })).toBeChecked();
  });
});

describe('Sistema de diseño', () => {
  it('muestra tokens, componentes y estados, y no dice nada prohibido', () => {
    render(
      <MemoryRouter>
        <SistemaDeDiseno />
      </MemoryRouter>,
    );
    for (const titulo of ['Color', 'Tipografía y espacio', 'Botones y campos', 'Comparación con la Ciudad', 'Tarjeta de indicador', 'Advertencias', 'Estados']) {
      expect(screen.getByRole('heading', { level: 2, name: titulo })).toBeInTheDocument();
    }
    expect(screen.getAllByText(/^Tema (claro|oscuro)$/)).toHaveLength(14); // 7 secciones x 2 temas
    expect(screen.getByRole('table')).toHaveAccessibleName(/Contraste medido/);
    for (const [nombre, regex] of PROHIBIDAS) expect(textoVisible(), nombre).not.toMatch(regex);
  });
});
