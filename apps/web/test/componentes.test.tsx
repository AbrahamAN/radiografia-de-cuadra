import { CODIGOS_ADVERTENCIA, CODIGOS_ERROR } from '@radiografia/dominio/contrato';
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ErrorDeApi, type CodigoErrorWeb } from '../src/api/cliente';
import { MENSAJES_DE_ERROR } from '../src/api/mensajes';
import { Advertencia } from '../src/componentes/Advertencia';
import { BarraComparacion } from '../src/componentes/BarraComparacion';
import { CampoDireccion } from '../src/componentes/CampoDireccion';
import { EstadoCargando } from '../src/componentes/EstadoCargando';
import { EstadoError } from '../src/componentes/EstadoError';
import { NumeroPrincipal } from '../src/componentes/NumeroPrincipal';
import { SelectorRadio } from '../src/componentes/SelectorRadio';
import { TarjetaIndicador } from '../src/componentes/TarjetaIndicador';
import { EXPLICACIONES } from '../src/lib/advertencias';
import { informeReal } from './ayudas';

afterEach(() => vi.useRealTimers());

describe('CampoDireccion', () => {
  it('un campo vacío o de solo espacios no llama a la API y avisa junto al campo', async () => {
    const onEnviar = vi.fn();
    render(<CampoDireccion onEnviar={onEnviar} />);
    const usuario = userEvent.setup();
    await usuario.click(screen.getByRole('button', { name: 'Ver informe' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Escribí una dirección');
    await usuario.type(screen.getByLabelText(/Dirección en la Ciudad/), '    ');
    await usuario.click(screen.getByRole('button', { name: 'Ver informe' }));
    expect(onEnviar).not.toHaveBeenCalled();
    expect(screen.getByLabelText(/Dirección en la Ciudad/)).toHaveAttribute('aria-invalid', 'true');
  });

  it('Enter envía la dirección sin espacios de más', async () => {
    const onEnviar = vi.fn();
    render(<CampoDireccion onEnviar={onEnviar} />);
    await userEvent.setup().type(screen.getByLabelText(/Dirección en la Ciudad/), '  Av.   Corrientes  1234 {Enter}');
    expect(onEnviar).toHaveBeenCalledExactlyOnceWith('Av. Corrientes 1234');
  });

  it('el error desaparece al escribir y el campo limita a 200 caracteres', async () => {
    render(<CampoDireccion onEnviar={() => undefined} />);
    const usuario = userEvent.setup();
    await usuario.click(screen.getByRole('button', { name: 'Ver informe' }));
    expect(screen.getByRole('alert')).not.toBeEmptyDOMElement();
    await usuario.type(screen.getByLabelText(/Dirección en la Ciudad/), 'a');
    expect(screen.getByRole('alert')).toBeEmptyDOMElement();
    expect(screen.getByLabelText(/Dirección en la Ciudad/)).toHaveAttribute('maxlength', '200');
  });
});

describe('SelectorRadio', () => {
  it('ofrece solo los 8 radios válidos y marca el elegido', () => {
    render(<SelectorRadio valor={300} onCambiar={() => undefined} />);
    const radios = screen.getAllByRole('radio');
    expect(radios.map((r) => (r as HTMLInputElement).value)).toEqual(['150', '200', '250', '300', '350', '400', '450', '500']);
    expect(radios.filter((r) => (r as HTMLInputElement).checked)).toHaveLength(1);
    expect(screen.getByRole('radio', { name: '300 m' })).toBeChecked();
  });

  it('avisa el radio elegido como número y se maneja con el teclado', async () => {
    const onCambiar = vi.fn();
    render(<SelectorRadio valor={300} onCambiar={onCambiar} />);
    const usuario = userEvent.setup();
    await usuario.click(screen.getByRole('radio', { name: '450 m' }));
    expect(onCambiar).toHaveBeenCalledWith(450);
    screen.getByRole('radio', { name: '300 m' }).focus();
    await usuario.keyboard('{ArrowRight}');
    expect(onCambiar).toHaveBeenLastCalledWith(350);
  });
});

describe('NumeroPrincipal', () => {
  it('formatea en es-AR y pega la unidad a la cifra', () => {
    render(<NumeroPrincipal etiqueta="hechos registrados" valor={1744} contexto="dentro de 300 m" />);
    expect(screen.getByText('1.744')).toBeInTheDocument();
    expect(screen.getByText('hechos registrados · dentro de 300 m')).toBeInTheDocument();
    render(<NumeroPrincipal etiqueta="hasta la estación" valor={275} unidad="m" />);
    expect(screen.getByText('m')).toBeInTheDocument();
  });
});

describe('BarraComparacion', () => {
  const comparacion = { percentilMenor: 40, percentilIgual: 20, medianaCiudad: 122, puntosGrilla: 2927, banda: 'medio' as const };

  it('escribe las tres cifras, la mediana y de cuántos puntos sale', () => {
    render(<BarraComparacion conteo={5} comparacion={comparacion} unidad="hechos" />);
    expect(screen.getByText('Menos hechos que esta zona').nextSibling).toHaveTextContent('40,0%');
    expect(screen.getByText('Lo mismo').nextSibling).toHaveTextContent('20,0%');
    expect(screen.getByText('Más hechos que esta zona').nextSibling).toHaveTextContent('40,0%');
    expect(screen.getByText('mediana: 122')).toBeInTheDocument();
    expect(screen.getByText(/2\.927 puntos/)).toBeInTheDocument();
  });

  it('la imagen de la barra tiene una descripción textual completa (no depende del color)', () => {
    render(<BarraComparacion conteo={5} comparacion={comparacion} unidad="hechos" />);
    expect(screen.getByRole('img')).toHaveAccessibleName('El 40,0% de la Ciudad tiene menos hechos, el 20,0% lo mismo y el 40,0% más.');
  });

  it('los tramos de la barra miden lo que dicen los porcentajes', () => {
    const { container } = render(<BarraComparacion conteo={5} comparacion={comparacion} unidad="hechos" />);
    const tramos = [...container.querySelectorAll<HTMLElement>('[role="img"] > span')];
    expect(tramos.map((t) => t.style.width)).toEqual(['40%', '20%']);
    expect(tramos[1]!.style.left).toBe('40%');
  });

  it('con conteo 0 no califica: solo dice cuánta Ciudad también tiene 0', () => {
    render(<BarraComparacion conteo={0} comparacion={{ ...comparacion, percentilMenor: 0, percentilIgual: 40.3 }} unidad="reclamos" />);
    expect(screen.queryByText(/Menos reclamos/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Más reclamos/)).not.toBeInTheDocument();
    expect(screen.getByText('También tiene 0').nextSibling).toHaveTextContent('40,3%');
    expect(screen.getByRole('img')).toHaveAccessibleName('El 40,3% de la Ciudad también tiene 0 reclamos.');
  });

  it('sin comparación lo dice, en lugar de dibujar una barra vacía', () => {
    render(<BarraComparacion conteo={3} comparacion={null} unidad="hechos" />);
    expect(screen.getByText('No hay comparación con la Ciudad para este radio.')).toBeInTheDocument();
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
  });

  it('los porcentajes fuera de rango no rompen la geometría', () => {
    const { container } = render(<BarraComparacion conteo={1} comparacion={{ ...comparacion, percentilMenor: 140, percentilIgual: -5 }} unidad="hechos" />);
    const tramos = [...container.querySelectorAll<HTMLElement>('[role="img"] > span')];
    expect(tramos.map((t) => t.style.width)).toEqual(['100%']);
  });
});

describe('Advertencia', () => {
  it('cada código de la API tiene su explicación: no se puede mostrar una advertencia sin explicarla', () => {
    expect(Object.keys(EXPLICACIONES).sort()).toEqual([...CODIGOS_ADVERTENCIA].sort());
  });

  it.each(CODIGOS_ADVERTENCIA)('%s se muestra con título y texto claros, sin el código', (codigo) => {
    const { container } = render(
      <ul>
        <Advertencia codigo={codigo} />
      </ul>,
    );
    const { titulo, texto } = EXPLICACIONES[codigo];
    expect(container).toHaveTextContent(titulo);
    expect(container).toHaveTextContent(texto);
    expect(container.textContent).not.toContain(codigo);
  });
});

describe('TarjetaIndicador', () => {
  it('muestra las frases del dominio tal cual, las advertencias y la fuente con su fecha', () => {
    const { delitos } = informeReal().indicadores;
    render(<TarjetaIndicador titulo="Delitos registrados" textos={delitos.texto} advertencias={delitos.advertencias} fuente={delitos.fuente} />);
    const tarjeta = screen.getByRole('region', { name: 'Delitos registrados' });
    for (const frase of delitos.texto) expect(tarjeta).toHaveTextContent(frase);
    expect(within(tarjeta).getAllByRole('listitem')).toHaveLength(delitos.advertencias.length);
    expect(tarjeta).toHaveTextContent('Licencia Creative Commons Attribution (CC-BY)');
    expect(tarjeta).toHaveTextContent('31 de diciembre de 2025');
    expect(within(tarjeta).getByRole('link')).toHaveAttribute('rel', 'noopener noreferrer');
  });
});

describe('EstadoCargando', () => {
  it('anuncia la búsqueda y, si tarda, que el servidor puede estar despertando', () => {
    const { rerender } = render(<EstadoCargando />);
    expect(screen.getByRole('status')).toHaveTextContent('Buscando el informe…');
    rerender(<EstadoCargando lento />);
    expect(screen.getByRole('status')).toHaveTextContent('despertando');
  });
});

const enRouter = (ui: React.ReactElement) => render(<MemoryRouter>{ui}</MemoryRouter>);

describe('EstadoError', () => {
  it('hay un mensaje para cada error de la API y para los del navegador', () => {
    expect(Object.keys(MENSAJES_DE_ERROR).sort()).toEqual([...CODIGOS_ERROR, 'SIN_CONEXION', 'TIEMPO_AGOTADO', 'RESPUESTA_INVALIDA'].sort());
  });

  it.each(Object.keys(MENSAJES_DE_ERROR) as CodigoErrorWeb[])('%s: título, explicación, una acción y ningún código ni texto técnico', (codigo) => {
    const { container } = enRouter(<EstadoError error={new ErrorDeApi(codigo, 'mensaje del servidor')} onReintentar={() => undefined} />);
    const { titulo, explicacion } = MENSAJES_DE_ERROR[codigo];
    expect(screen.getByRole('alert')).toHaveTextContent(titulo);
    expect(container).toHaveTextContent(explicacion);
    expect(container.textContent).not.toMatch(/[A-Z]{3,}_[A-Z_]{3,}/);
    expect(container.textContent).not.toMatch(/undefined|null|TypeError|Error:/);
    expect(container.querySelectorAll('button, a').length).toBeGreaterThanOrEqual(1);
  });

  it('solo una dirección que no existe muestra el mensaje del servicio de direcciones', () => {
    enRouter(<EstadoError error={new ErrorDeApi('DIRECCION_NO_ENCONTRADA', 'Calle inexistente: asdf, CABA')} onReintentar={() => undefined} />);
    expect(screen.getByRole('alert')).toHaveTextContent('Calle inexistente: asdf, CABA');
  });

  it('los errores de conexión ofrecen Reintentar y lo llaman', async () => {
    const onReintentar = vi.fn();
    enRouter(<EstadoError error={new ErrorDeApi('SIN_CONEXION')} onReintentar={onReintentar} />);
    await userEvent.setup().click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(onReintentar).toHaveBeenCalledOnce();
  });

  it('el límite de uso muestra una cuenta regresiva y habilita el botón recién al llegar al plazo', async () => {
    vi.useFakeTimers();
    const onReintentar = vi.fn();
    enRouter(<EstadoError error={new ErrorDeApi('LIMITE_DE_USO_EXCEDIDO', '', 10)} onReintentar={onReintentar} />);
    const boton = (): HTMLElement => screen.getByRole('button');
    expect(boton()).toHaveTextContent('Probar de nuevo en 10 s');
    expect(boton()).toBeDisabled();
    await act(() => vi.advanceTimersByTimeAsync(4_000));
    expect(boton()).toHaveTextContent('Probar de nuevo en 6 s');
    expect(boton()).toBeDisabled();
    await act(() => vi.advanceTimersByTimeAsync(6_500));
    expect(boton()).toHaveTextContent('Probar de nuevo');
    expect(boton()).toBeEnabled();
  });

  it('la cuenta usa el reloj: si la pestaña estuvo dormida, no queda desfasada', async () => {
    vi.useFakeTimers();
    enRouter(<EstadoError error={new ErrorDeApi('LIMITE_DE_USO_EXCEDIDO', '', 30)} onReintentar={() => undefined} />);
    // La pestaña "durmió" 25 s: el reloj avanzó de golpe y el intervalo se dispara una sola vez.
    await act(async () => {
      vi.setSystemTime(Date.now() + 25_000);
      await vi.advanceTimersByTimeAsync(250);
    });
    expect(screen.getByRole('button')).toHaveTextContent('Probar de nuevo en 5 s');
  });

  it('sin Retry-After la espera es de 60 s', () => {
    enRouter(<EstadoError error={new ErrorDeApi('LIMITE_DE_USO_EXCEDIDO')} onReintentar={() => undefined} />);
    expect(screen.getByRole('button')).toHaveTextContent('Probar de nuevo en 60 s');
  });

  it('una dirección inexistente lleva de vuelta a los ejemplos', () => {
    enRouter(<EstadoError error={new ErrorDeApi('DIRECCION_NO_ENCONTRADA')} onReintentar={() => undefined} />);
    expect(screen.getByRole('link', { name: 'Probar con un ejemplo' })).toHaveAttribute('href', '/');
  });
});
