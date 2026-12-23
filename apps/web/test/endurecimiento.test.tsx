import type { Informe as TipoInforme } from '@radiografia/dominio/contrato';
import { act, render, renderHook, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ErrorDeApi, pedirInforme } from '../src/api/cliente';
import { useInforme } from '../src/api/use-informe';
import { FuenteDelDato, urlSegura } from '../src/componentes/FuenteDelDato';
import { EstadoError } from '../src/componentes/EstadoError';
import { LimiteDeErrores } from '../src/componentes/LimiteDeErrores';
import { urlApi } from '../src/config';
import { reiniciarPrimeraPantalla } from '../src/lib/use-pantalla';
import { rotulo } from '../src/componentes/TarjetasDelInforme';
import Explorador from '../src/paginas/Explorador';
import { alertaConTexto, informeReal, respuestaJson } from './ayudas';

vi.mock('../src/componentes/MapaCargable', () => ({ MapaCargable: () => <div data-testid="mapa" /> }));

let fetchSimulado: ReturnType<typeof vi.fn>;
beforeEach(() => {
  fetchSimulado = vi.fn();
  vi.stubGlobal('fetch', fetchSimulado);
  reiniciarPrimeraPantalla();
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.useRealTimers();
  document.title = '';
});

function Ubicacion() {
  const l = useLocation();
  return <div data-testid="ubicacion">{`${l.pathname}${l.search}`}</div>;
}
function Atras() {
  const navegar = useNavigate();
  return (
    <button type="button" onClick={() => navegar(-1)}>
      ir atrás
    </button>
  );
}
const ubicacion = (): string => screen.getByTestId('ubicacion').textContent ?? '';

function pantallas(entradas: string[], indice?: number) {
  return render(
    <MemoryRouter initialEntries={entradas} {...(indice === undefined ? {} : { initialIndex: indice })}>
      <Routes>
        <Route path="/" element={<Explorador />} />
      </Routes>
      <Ubicacion />
      <Atras />
    </MemoryRouter>,
  );
}

describe('la URL de la API sale de VITE_API_URL', () => {
  it('urlApi lee la variable en cada llamada y le saca las barras del final', () => {
    expect(urlApi()).toBe('');
    vi.stubEnv('VITE_API_URL', ' https://api.cuadra.test// ');
    expect(urlApi()).toBe('https://api.cuadra.test');
  });

  it('sin definirla, pide al mismo origen; definida, pide a esa dirección', async () => {
    const traer = vi.fn(async () => respuestaJson(informeReal())) as unknown as typeof fetch;
    await pedirInforme({ direccion: 'Av. Corrientes 1234', radio: 300, traer });
    expect((traer as unknown as ReturnType<typeof vi.fn>).mock.calls[0]![0]).toMatch(/^\/v1\/informe\?/);
    vi.stubEnv('VITE_API_URL', 'https://api.cuadra.test/');
    await pedirInforme({ direccion: 'Av. Corrientes 1234', radio: 300, traer });
    expect((traer as unknown as ReturnType<typeof vi.fn>).mock.calls[1]![0]).toMatch(/^https:\/\/api\.cuadra\.test\/v1\/informe\?/);
  });

  it('la pantalla de informe pide a la API configurada, no al mismo origen', async () => {
    vi.stubEnv('VITE_API_URL', 'https://api.cuadra.test');
    fetchSimulado.mockResolvedValue(respuestaJson(informeReal()));
    pantallas(['/?direccion=Av.+Corrientes+1234']);
    await screen.findByRole('region', { name: 'Delitos registrados' });
    expect(fetchSimulado.mock.calls[0]![0]).toMatch(/^https:\/\/api\.cuadra\.test\/v1\/informe\?/);
  });
});

describe('LimiteDeErrores: una parte rota no deja la página en blanco', () => {
  const Rompe = (): never => {
    throw new Error('Failed to fetch dynamically imported module');
  };

  it('muestra la alternativa y permite reintentar', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    let rompe = true;
    const Parte = () => (rompe ? <Rompe /> : <p>funciona</p>);
    render(
      <LimiteDeErrores alternativa={(reintentar) => <button onClick={reintentar}>reintentar parte</button>}>
        <Parte />
      </LimiteDeErrores>,
    );
    expect(screen.queryByText('funciona')).not.toBeInTheDocument();
    rompe = false;
    await userEvent.setup().click(screen.getByRole('button', { name: 'reintentar parte' }));
    expect(screen.getByText('funciona')).toBeInTheDocument();
  });
});

describe('claves peligrosas que llegan de la API', () => {
  it('rotulo no devuelve objetos del prototipo', () => {
    const tabla = { Robo: 'Robos' };
    expect(rotulo(tabla, 'Robo')).toBe('Robos');
    for (const clave of ['__proto__', 'constructor', 'toString', 'hasOwnProperty', 'Desconocida']) expect(rotulo(tabla, clave)).toBe(clave);
  });

  it('un informe con "__proto__" en porTipo y porCategoria se dibuja sin tirar abajo la pantalla', async () => {
    const informe = JSON.stringify(informeReal());
    const cuerpo = informe
      .replace('"porTipo":{', '"porTipo":{"__proto__":5,"constructor":3,')
      .replace('"porCategoria":{', '"porCategoria":{"__proto__":1,"toString":2,');
    expect(cuerpo).toContain('"__proto__":5');
    fetchSimulado.mockResolvedValue(new Response(cuerpo, { headers: { 'content-type': 'application/json' } }));
    pantallas(['/?direccion=Av.+Corrientes+1234']);
    const delitos = await screen.findByRole('region', { name: 'Delitos registrados' });
    expect(within(delitos).getByText('__proto__')).toBeInTheDocument();
    expect(within(delitos).getByText('constructor')).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Subte más cercano' })).toBeInTheDocument();
  });
});

describe('FuenteDelDato: solo enlaza http(s)', () => {
  it.each([
    ['https://data.buenosaires.gob.ar/dataset/delitos', true],
    ['http://ejemplo.test/', true],
    ['javascript:alert(1)', false],
    ['data:text/html,<script>alert(1)</script>', false],
    ['vbscript:x', false],
    ['//sin-esquema.test', false],
    ['no es una url', false],
    ['', false],
  ])('%s -> %s', (url, seEnlaza) => {
    expect(urlSegura(url) !== null).toBe(seEnlaza);
    const { container } = render(<FuenteDelDato fuente={{ nombre: 'Fuente X', url, licencia: 'CC-BY', fechaDato: '2025-12-31' }} />);
    expect(container.querySelectorAll('a').length).toBe(seEnlaza ? 1 : 0);
    expect(container).toHaveTextContent('Fuente X');
  });
});

describe('historial: "atrás" no vuelve a una URL inválida', () => {
  it('un radio inválido se corrige con replace: atrás lleva a la pantalla anterior, no al radio corregido', async () => {
    fetchSimulado.mockResolvedValue(respuestaJson(informeReal()));
    // La persona venía de la portada y entró (por un enlace viejo) a un informe con radio inválido.
    pantallas(['/', '/?direccion=Av.+Corrientes+1234&radio=275'], 1);
    await waitFor(() => expect(ubicacion()).toContain('radio=300'));
    await screen.findByRole('region', { name: 'Delitos registrados' });
    // Con `push` quedaría [/, ...275, ...300] y atrás volvería a 275 (que se re-normaliza): la persona quedaría atrapada.
    await userEvent.setup().click(screen.getByRole('button', { name: 'ir atrás' }));
    expect(ubicacion()).toBe('/');
  });

  it('un cambio de radio elegido por la persona sí queda en el historial (atrás vuelve al radio anterior)', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const usuario = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    fetchSimulado.mockResolvedValue(respuestaJson(informeReal()));
    pantallas(['/?direccion=Av.+Corrientes+1234&radio=300']);
    await screen.findByRole('region', { name: 'Delitos registrados' });
    await usuario.click(screen.getByRole('radio', { name: '450 m' }));
    await act(() => vi.advanceTimersByTimeAsync(400));
    expect(ubicacion()).toContain('radio=450');
    await usuario.click(screen.getByRole('button', { name: 'ir atrás' }));
    expect(ubicacion()).toContain('radio=300');
    expect(screen.getByRole('radio', { name: '300 m' })).toBeChecked();
  });
});

describe('useInforme: nunca muestra el informe de otra dirección', () => {
  it('al cambiar de dirección el informe anterior desaparece en el mismo render, no un instante después', async () => {
    const a = informeReal('informe-corrientes-1234.json');
    const b = informeReal('informe-honduras-5000.json');
    let resolverB!: (i: TipoInforme) => void;
    const pedir = vi.fn((o: { direccion: string }) =>
      o.direccion === 'A' ? Promise.resolve(a) : new Promise<TipoInforme>((r) => (resolverB = r)),
    );
    const { result, rerender } = renderHook(({ d }) => useInforme({ tipo: 'direccion', direccion: d }, 300, pedir as never), { initialProps: { d: 'A' } });
    await waitFor(() => expect(result.current.informe).toBe(a));

    const vistos: (TipoInforme | null)[] = [];
    rerender({ d: 'B' });
    vistos.push(result.current.informe); // el primer render con la dirección nueva
    expect(vistos[0]).toBeNull();
    expect(result.current.estado).toBe('cargando');

    await act(async () => resolverB(b));
    expect(result.current.informe).toBe(b);
  });

  it('con otro radio de la MISMA dirección se conserva el informe mientras llega el nuevo', async () => {
    const a = informeReal();
    let resolver!: (i: TipoInforme) => void;
    const pedir = vi.fn((o: { radio: number }) => (o.radio === 300 ? Promise.resolve(a) : new Promise<TipoInforme>((r) => (resolver = r))));
    const { result, rerender } = renderHook(({ r }) => useInforme({ tipo: 'direccion', direccion: 'A' }, r, pedir as never), { initialProps: { r: 300 } });
    await waitFor(() => expect(result.current.informe).toBe(a));
    rerender({ r: 400 });
    expect(result.current.informe).toBe(a);
    expect(result.current.estado).toBe('cargando');
    await act(async () => resolver({ ...a, radioMetros: 400 }));
    expect(result.current.informe?.radioMetros).toBe(400);
  });

  it('sin consulta no pide nada', () => {
    const pedir = vi.fn();
    renderHook(() => useInforme(null, 300, pedir as never));
    expect(pedir).not.toHaveBeenCalled();
  });
});

describe('Informe: direcciones largas, años y anuncios', () => {
  it('una dirección de más de 200 caracteres en la URL se avisa y no se pide ni se recorta', async () => {
    pantallas([`/?direccion=${'a'.repeat(201)}`]);
    expect(await alertaConTexto('Revisá la dirección')).toBeInTheDocument();
    expect(fetchSimulado).not.toHaveBeenCalled();
  });

  it('el año de los textos sale de la ventana y de la fuente, no está escrito a mano', async () => {
    const informe = informeReal();
    const otro = {
      ...informe,
      ventana: { desde: '2026-01-01', hasta: '2026-12-31' },
      indicadores: { ...informe.indicadores, inundaciones: { ...informe.indicadores.inundaciones, fuente: { ...informe.indicadores.inundaciones.fuente, fechaDato: '2021-03-04' } } },
    };
    fetchSimulado.mockResolvedValue(respuestaJson(otro));
    pantallas(['/?direccion=Av.+Corrientes+1234']);
    await screen.findByRole('region', { name: 'Anegamiento (relevamiento de 2021)' });
    expect(screen.getByText(/hechos y reclamos de 2026/)).toBeInTheDocument();
    expect(screen.getByText(/reclamos en 2026/)).toBeInTheDocument();
    // El título de la tarjeta ya no dice 2019: ese año solo queda en las frases de la API y en la advertencia DATO_2019, que se llama así.
    expect(screen.queryByRole('region', { name: 'Anegamiento (relevamiento de 2019)' })).not.toBeInTheDocument();
  });

  it('anuncia que el informe está listo en una región en vivo que ya existía', async () => {
    fetchSimulado.mockResolvedValue(respuestaJson(informeReal()));
    const { container } = pantallas(['/?direccion=Av.+Corrientes+1234']);
    const region = container.querySelector('[aria-live="polite"].sr-only')!;
    expect(region).toBeEmptyDOMElement();
    await waitFor(() => expect(region).toHaveTextContent('Informe listo para Corrientes Av. 1234'));
  });
});

describe('título de la pestaña y foco al navegar', () => {
  it('la primera pantalla no roba el foco; al buscar, el título cambia y el foco queda en el buscador', async () => {
    fetchSimulado.mockResolvedValue(respuestaJson(informeReal()));
    pantallas(['/']);
    expect(document.title).toBe('Radiografía de la cuadra');
    expect(document.activeElement).toBe(document.body); // el primer Tab queda libre para "Saltar al contenido"

    await userEvent.setup().type(screen.getByLabelText(/Dirección en la Ciudad/), 'Av. Corrientes 1234{Enter}');
    await screen.findByRole('region', { name: 'Delitos registrados' });
    // Es la misma pantalla: no hay nada que enfocar de nuevo. El resultado se anuncia en la región en vivo.
    expect(document.activeElement).toBe(screen.getByLabelText(/Dirección en la Ciudad/));
    await waitFor(() => expect(document.title).toBe('Corrientes Av. 1234 · Radiografía de la cuadra'));
  });
});

describe('EstadoError: la alerta no incluye la cuenta regresiva', () => {
  it('el botón con la cuenta que cambia cada segundo queda fuera de la región role="alert"', () => {
    render(
      <MemoryRouter>
        <EstadoError error={new ErrorDeApi('LIMITE_DE_USO_EXCEDIDO', '', 30)} onReintentar={() => undefined} />
      </MemoryRouter>,
    );
    const alerta = screen.getByRole('alert');
    expect(alerta).toHaveTextContent('Hiciste demasiados pedidos');
    expect(within(alerta).queryByRole('button')).not.toBeInTheDocument();
    expect(screen.getByRole('button')).toHaveTextContent('Probar de nuevo en 30 s');
  });
});
