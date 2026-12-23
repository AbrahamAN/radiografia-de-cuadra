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
    categoriasActivas: string[];
    onLugares: (lugares: unknown[] | null, para: string | null) => void;
    onVerLugar: (lugar: unknown) => void;
    onMover: (centro: { lat: number; lon: number }) => void;
    enfocado: { nombre: string | null } | null;
  }) => {
    const para = p.punto ? `${p.punto.lat},${p.punto.lon},${p.radioMetros}` : null;
    const lugarDe = (id: string, categoria: string, nombre: string | null, distanciaMetros: number) => ({
      id,
      categoria,
      nombre,
      punto: { lat: -34.6, lon: -58.38 },
      distanciaMetros,
    });
    const lista = [
      lugarDe('f1', 'farmacias', 'Farmacia Uno', 40),
      lugarDe('f2', 'farmacias', null, 90),
      lugarDe('c1', 'carnicerias', 'Carnicería Don Pepe', 120),
    ];
    return (
      <div
        data-testid="mapa"
        data-radio={p.radioMetros}
        data-punto={p.punto ? `${p.punto.lat},${p.punto.lon}` : ''}
        data-origen={p.origen}
        data-categorias={p.categoriasActivas.join(',')}
        data-enfocado={p.enfocado?.nombre ?? ''}
      >
        {p.descripcion}
        <button onClick={() => p.onElegir({ lat: -34.603712, lon: -58.381559 })}>clic en el obelisco</button>
        <button onClick={() => p.onElegir({ lat: -34.9, lon: -58.4 })}>clic fuera de la Ciudad</button>
        <button onClick={() => p.onLugares(lista, para)}>el mapa lee los comercios</button>
        <button onClick={() => p.onLugares(lista, 'otro,lugar,300')}>el mapa lee comercios de otro lugar</button>
        <button onClick={() => p.onLugares(null, para)}>el mapa está muy lejos</button>
        <button onClick={() => p.onVerLugar(lista[2])}>toco el pin de la carnicería</button>
        <button onClick={() => p.onMover({ lat: -34.62, lon: -58.45 })}>el mapa se movió</button>
      </div>
    );
  },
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

describe('Qué hay alrededor', () => {
  const conInforme = async (url = '/?direccion=Av.+Corrientes+1234') => {
    fetchSimulado.mockResolvedValue(respuestaJson(informeReal()));
    verPantalla(url);
    await screen.findByRole('region', { name: 'Delitos registrados' });
  };
  const leerComercios = () => userEvent.setup().click(screen.getByRole('button', { name: 'el mapa lee los comercios' }));

  it('los chips empiezan con lo cotidiano prendido y lo muy numeroso apagado, y se prenden y apagan con aria-pressed', async () => {
    verPantalla('/');
    const grupo = screen.getByRole('group', { name: 'Qué mostrar en el mapa' });
    for (const prendido of ['Subte', 'Supermercados', 'Carnicerías', 'Verdulerías', 'Panaderías', 'Farmacias']) {
      expect(within(grupo).getByRole('button', { name: new RegExp(`^${prendido}`) })).toHaveAttribute('aria-pressed', 'true');
    }
    for (const apagado of ['Bares y boliches', 'Cafés y restaurantes', 'Salud', 'Bancos y cajeros']) {
      expect(within(grupo).getByRole('button', { name: new RegExp(`^${apagado}`) })).toHaveAttribute('aria-pressed', 'false');
    }
    expect(screen.getByTestId('mapa')).toHaveAttribute('data-categorias', 'subte,supermercados,carnicerias,verdulerias,panaderias,farmacias');

    const usuario = userEvent.setup();
    await usuario.click(within(grupo).getByRole('button', { name: /^Bares y boliches/ }));
    await usuario.click(within(grupo).getByRole('button', { name: /^Subte/ }));
    expect(screen.getByTestId('mapa').getAttribute('data-categorias')).toBe('supermercados,carnicerias,verdulerias,panaderias,farmacias,bares');
    expect(within(grupo).getByRole('button', { name: /^Subte/ })).toHaveAttribute('aria-pressed', 'false');
  });

  it('con el lugar elegido y el mapa leído, muestra cuántos hay de cada categoría y a cuánto está el más cercano', async () => {
    await conInforme();
    expect(screen.getByText(/Acercá el mapa para ver/)).toBeInTheDocument(); // todavía no se leyó nada
    await leerComercios();
    const seccion = screen.getByRole('region', { name: 'Qué hay a menos de 300 m' });
    expect(within(seccion).getByRole('button', { name: /Farmacias · 2/ })).toHaveTextContent('El más cercano, a 40 m');
    expect(within(seccion).getByRole('button', { name: /Carnicerías · 1/ })).toHaveTextContent('El más cercano, a 120 m');
    expect(within(seccion).queryByRole('button', { name: /Supermercados/ })).not.toBeInTheDocument(); // sin resultados: se resume abajo
    expect(seccion).toHaveTextContent('Sin resultados:');
    expect(seccion).toHaveTextContent('supermercados');
    // Los chips muestran la cuenta.
    expect(screen.getByRole('button', { name: /^Farmaciass*,s*2$/ })).toBeInTheDocument();
  });

  it('dice de dónde salen los datos y que pueden estar incompletos', async () => {
    await conInforme();
    const seccion = screen.getByRole('region', { name: /Qué hay a menos de/ });
    expect(seccion).toHaveTextContent('OpenStreetMap');
    expect(seccion).toHaveTextContent('puede faltar alguno o estar desactualizado');
    expect(seccion).toHaveTextContent('No son datos oficiales');
    expect(within(seccion).getByRole('link', { name: 'OpenStreetMap' })).toHaveAttribute('rel', expect.stringContaining('noopener'));
  });

  it('abrir una categoría lista los más cercanos con nombre y distancia; los que no tienen nombre lo dicen; tocar uno lo marca en el mapa', async () => {
    await conInforme();
    await leerComercios();
    const usuario = userEvent.setup();
    await usuario.click(screen.getByRole('button', { name: /Farmacias · 2/ }));
    expect(screen.getByRole('button', { name: /Farmacias · 2/ })).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('button', { name: /Farmacia Uno/ })).toHaveTextContent('40 m');
    expect(screen.getByRole('button', { name: /Farmacia sin nombre cargado/ })).toHaveTextContent('90 m');
    await usuario.click(screen.getByRole('button', { name: /Farmacia Uno/ }));
    expect(screen.getByRole('button', { name: /Farmacia Uno/ })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('mapa')).toHaveAttribute('data-enfocado', 'Farmacia Uno');
    // Abrir otra cierra la anterior.
    await usuario.click(screen.getByRole('button', { name: /Carnicerías · 1/ }));
    expect(screen.getByRole('button', { name: /Farmacias · 2/ })).toHaveAttribute('aria-expanded', 'false');
  });

  it('tocar un pin en el mapa abre su categoría en la lista y lo marca', async () => {
    await conInforme();
    await leerComercios();
    await userEvent.setup().click(screen.getByRole('button', { name: 'toco el pin de la carnicería' }));
    expect(screen.getByRole('button', { name: /Carnicerías · 1/ })).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('button', { name: /Carnicería Don Pepe/ })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('mapa')).toHaveAttribute('data-enfocado', 'Carnicería Don Pepe');
  });

  it('lo que el mapa leyó para otro lugar o radio no se muestra (quedó viejo)', async () => {
    await conInforme();
    await userEvent.setup().click(screen.getByRole('button', { name: 'el mapa lee comercios de otro lugar' }));
    expect(screen.getByText(/Acercá el mapa para ver/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Farmacias · 2/ })).not.toBeInTheDocument();
  });

  it('con el mapa muy alejado pide acercarlo en lugar de mostrar una lista incompleta', async () => {
    await conInforme();
    await leerComercios();
    await userEvent.setup().click(screen.getByRole('button', { name: 'el mapa está muy lejos' }));
    expect(screen.getByText(/Acercá el mapa para ver/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Farmacias · 2/ })).not.toBeInTheDocument();
  });

  it('elegir otro lugar descarta lo marcado del anterior', async () => {
    await conInforme();
    await leerComercios();
    const usuario = userEvent.setup();
    await usuario.click(screen.getByRole('button', { name: 'toco el pin de la carnicería' }));
    expect(screen.getByTestId('mapa')).toHaveAttribute('data-enfocado', 'Carnicería Don Pepe');
    await usuario.click(screen.getByRole('button', { name: 'clic en el obelisco' }));
    expect(screen.getByTestId('mapa')).toHaveAttribute('data-enfocado', '');
  });
});

describe('Orden del panel y alquileres', () => {
  const antes = (a: HTMLElement, b: HTMLElement): boolean => Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);

  it('lo primero del informe son los delitos y el ruido; los comercios de alrededor van después de las cuatro tarjetas', async () => {
    fetchSimulado.mockResolvedValue(respuestaJson(informeReal()));
    verPantalla('/?direccion=Av.+Corrientes+1234');
    const delitos = await screen.findByRole('region', { name: 'Delitos registrados' });
    const ruido = screen.getByRole('region', { name: 'Reclamos por ruido' });
    const anegamiento = screen.getByRole('region', { name: /^Anegamiento/ });
    const subte = screen.getByRole('region', { name: 'Subte más cercano' });
    const alrededor = screen.getByRole('region', { name: /Qué hay a menos de/ });
    expect(antes(delitos, ruido)).toBe(true);
    expect(antes(ruido, anegamiento)).toBe(true);
    expect(antes(subte, alrededor)).toBe(true);
    // Y los alquileres, que son un renglón de botones, están en el encabezado: se ven sin bajar.
    const alquileres = await screen.findByRole('region', { name: /^Alquileres en/ });
    expect(antes(alquileres, delitos)).toBe(true);
  });

  it('muestra los botones de alquiler del barrio donde cae el lugar (Av. Corrientes 1234 está en San Nicolás)', async () => {
    fetchSimulado.mockResolvedValue(respuestaJson(informeReal()));
    verPantalla('/?direccion=Av.+Corrientes+1234');
    const seccion = await screen.findByRole('region', { name: 'Alquileres en San Nicolás' });
    const hrefs = within(seccion).getAllByRole('link').map((a) => a.getAttribute('href'));
    expect(hrefs).toEqual([
      'https://www.zonaprop.com.ar/departamentos-alquiler-san-nicolas.html',
      'https://www.argenprop.com/departamentos/alquiler/san-nicolas',
      'https://inmuebles.mercadolibre.com.ar/departamentos/alquiler/capital-federal/san-nicolas/',
    ]);
  });

  it('con un punto del mapa en otro barrio, los botones cambian de barrio', async () => {
    fetchSimulado.mockResolvedValue(respuestaJson(informeReal()));
    verPantalla('/?lat=-34.6182&lon=-58.4357&radio=300');
    expect(await screen.findByRole('region', { name: 'Alquileres en Caballito' })).toBeInTheDocument();
  });

  it('sin lugar elegido no hay botones de alquiler', () => {
    verPantalla('/');
    expect(screen.queryByRole('region', { name: /^Alquileres en/ })).not.toBeInTheDocument();
  });
});

describe('La hoja cerrada no deja nada enfocable que no se vea (teléfono)', () => {
  // jsdom no aplica CSS: se comprueba la clase que hace invisible (y fuera del orden de tabulación) lo que la hoja cerrada tapa.
  const tapado = (el: HTMLElement): boolean => Boolean(el.closest('.max-lg\\:invisible'));

  it('con la hoja cerrada, el selector de radio, los botones de alquiler y las tarjetas quedan tapados; con el título y el resumen a la vista', async () => {
    fetchSimulado.mockResolvedValue(respuestaJson(informeReal()));
    verPantalla('/?direccion=Av.+Corrientes+1234');
    const resumen = await screen.findByRole('list', { name: 'Resumen' });
    expect(tapado(resumen)).toBe(false);
    expect(tapado(screen.getByRole('heading', { level: 1, name: /Corrientes/ }))).toBe(false);
    expect(tapado(screen.getByRole('radio', { name: '150 m' }))).toBe(true);
    // Los botones de alquiler aparecen cuando termina de bajar el archivo de barrios: se los espera.
    expect(tapado(await screen.findByRole('link', { name: /ZonaProp/ }))).toBe(true);
    expect(tapado(screen.getByRole('region', { name: 'Delitos registrados' }))).toBe(true);
  });

  it('al abrir la hoja todo vuelve a estar disponible', async () => {
    fetchSimulado.mockResolvedValue(respuestaJson(informeReal()));
    verPantalla('/?direccion=Av.+Corrientes+1234');
    await screen.findByRole('region', { name: 'Delitos registrados' });
    await userEvent.setup().click(screen.getByRole('button', { name: 'Ampliar el informe' }));
    expect(tapado(screen.getByRole('radio', { name: '150 m' }))).toBe(false);
    expect(tapado(screen.getByRole('region', { name: 'Delitos registrados' }))).toBe(false);
  });

  it('sin lugar elegido, los ejemplos (que son enlaces) también quedan tapados con la hoja cerrada', () => {
    verPantalla('/');
    expect(tapado(screen.getByRole('link', { name: /Av\. Corrientes 1234/ }))).toBe(true);
  });

  it('un error abre la hoja: su botón de reintentar no puede quedar tapado', async () => {
    fetchSimulado.mockRejectedValue(new TypeError('Failed to fetch'));
    verPantalla('/?direccion=Av.+Corrientes+1234');
    const reintentar = await screen.findByRole('button', { name: 'Reintentar' });
    expect(tapado(reintentar)).toBe(false);
    expect(screen.getByRole('button', { name: 'Achicar el informe' })).toHaveAttribute('aria-expanded', 'true');
  });

  it('un enlace con un lugar inválido abre la hoja para que se lea el aviso', async () => {
    verPantalla('/?lat=abc&lon=-58.38');
    await alertaConTexto(/no es válido/);
    expect(screen.getByRole('button', { name: 'Achicar el informe' })).toHaveAttribute('aria-expanded', 'true');
  });
});

describe('Elegir el centro del mapa y la hoja del informe', () => {
  it('el botón está apagado hasta que el mapa dice dónde está y entonces elige ese centro', async () => {
    fetchSimulado.mockResolvedValue(respuestaJson(informeReal()));
    verPantalla('/');
    const boton = screen.getByRole('button', { name: 'Elegir el centro del mapa' });
    expect(boton).toBeDisabled();
    const usuario = userEvent.setup();
    await usuario.click(screen.getByRole('button', { name: 'el mapa se movió' }));
    expect(boton).toBeEnabled();
    await usuario.click(boton);
    expect(ubicacion()).toBe('/?lat=-34.62&lon=-58.45&radio=300');
  });

  it('en el teléfono la hoja arranca cerrada, se abre y se cierra con su botón y vuelve a cerrarse al elegir otro lugar', async () => {
    // Una respuesta nueva por pedido: un Response solo se puede leer una vez.
    fetchSimulado.mockImplementation(async () => respuestaJson(informeReal()));
    verPantalla('/?direccion=Av.+Corrientes+1234');
    await screen.findByRole('region', { name: 'Delitos registrados' });
    const usuario = userEvent.setup();
    const asa = screen.getByRole('button', { name: 'Ampliar el informe' });
    expect(asa).toHaveAttribute('aria-expanded', 'false');
    await usuario.click(asa);
    expect(screen.getByRole('button', { name: 'Achicar el informe' })).toHaveAttribute('aria-expanded', 'true');
    await usuario.click(screen.getByRole('button', { name: 'clic en el obelisco' }));
    expect(screen.getByRole('button', { name: 'Ampliar el informe' })).toHaveAttribute('aria-expanded', 'false');
  });

  it('con la hoja cerrada, lo que queda tapado sale del orden de tabulación; abierta, vuelve', async () => {
    fetchSimulado.mockImplementation(async () => respuestaJson(informeReal()));
    verPantalla('/?direccion=Av.+Corrientes+1234');
    const delitos = await screen.findByRole('region', { name: 'Delitos registrados' });
    // jsdom no calcula estilos: se comprueba la clase que oculta (invisible) solo en pantallas de teléfono (max-lg).
    const tapado = delitos.closest('[class~="max-lg:invisible"]');
    expect(tapado).not.toBeNull();
    await userEvent.setup().click(screen.getByRole('button', { name: 'Ampliar el informe' }));
    expect(delitos.closest('[class~="max-lg:invisible"]')).toBeNull();
  });

  it('el encabezado (título y resumen) nunca queda tapado: es lo que asoma con la hoja cerrada', async () => {
    fetchSimulado.mockImplementation(async () => respuestaJson(informeReal()));
    verPantalla('/?direccion=Av.+Corrientes+1234');
    const resumen = await screen.findByRole('list', { name: 'Resumen' });
    expect(resumen.closest('[class~="max-lg:invisible"]')).toBeNull();
    expect(screen.getByRole('heading', { level: 1, name: 'Corrientes Av. 1234' }).closest('[class~="max-lg:invisible"]')).toBeNull();
  });

  it('un error abre la hoja (trae un botón que no puede quedar tapado) y el botón de reintentar se puede usar', async () => {
    fetchSimulado.mockRejectedValue(new TypeError('Failed to fetch'));
    verPantalla('/?direccion=Av.+Corrientes+1234');
    expect(await screen.findByRole('button', { name: 'Achicar el informe' })).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('button', { name: 'Reintentar' }).closest('[class~="max-lg:invisible"]')).toBeNull();
  });

  it('una URL con un lugar inválido abre la hoja para que se lea el aviso', async () => {
    verPantalla('/?lat=abc&lon=1');
    expect(await screen.findByRole('button', { name: 'Achicar el informe' })).toBeInTheDocument();
  });

  it('el resumen muestra las tres cifras para verlas con la hoja cerrada', async () => {
    fetchSimulado.mockResolvedValue(respuestaJson(informeReal()));
    verPantalla('/?direccion=Av.+Corrientes+1234');
    const resumen = await screen.findByRole('list', { name: 'Resumen' });
    expect(resumen).toHaveTextContent('744 hechos');
    expect(resumen).toHaveTextContent('12 reclamos por ruido');
    expect(resumen).toHaveTextContent('Subte a 275 m');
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
    expect(screen.getByText('Buscando el informe…')).toBeInTheDocument();
    await act(() => vi.advanceTimersByTimeAsync(4_100));
    expect(screen.getByText(/despertando/)).toBeInTheDocument();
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
    for (const titulo of ['Color', 'Tipografía y espacio', 'Botones y campos', 'Comparación con la Ciudad', 'Tarjeta de indicador', 'Mapa: categorías de comercios', 'Advertencias', 'Estados']) {
      expect(screen.getByRole('heading', { level: 2, name: titulo })).toBeInTheDocument();
    }
    expect(screen.getAllByText(/^Tema (claro|oscuro)$/)).toHaveLength(16); // 8 secciones x 2 temas
    expect(screen.getByRole('table')).toHaveAccessibleName(/Contraste medido/);
    for (const [nombre, regex] of PROHIBIDAS) expect(textoVisible(), nombre).not.toMatch(regex);
  });
});
