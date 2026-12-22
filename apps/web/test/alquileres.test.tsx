import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import barriosJson from '../src/contorno/barrios.json';
import { AlquileresEnLaZona } from '../src/componentes/AlquileresEnLaZona';
import { enlacesDeAlquiler, EXCEPCIONES, PORTALES, slugDeBarrio } from '../src/lib/alquileres';
import { barrioDe, nombreVisible, type Barrio } from '../src/lib/barrios';

const barrios = barriosJson as unknown as Barrio[];

describe('barrios de BA Data', () => {
  it('son los 48 de la Ciudad, cada uno con un contorno cerrado de verdad', () => {
    expect(barrios).toHaveLength(48);
    expect(new Set(barrios.map((b) => b.nombre)).size).toBe(48);
    for (const b of barrios) {
      expect(b.poligono.length, b.nombre).toBeGreaterThanOrEqual(5);
      expect(b.poligono[0], b.nombre).toEqual(b.poligono.at(-1));
      expect(b.comuna).toBeGreaterThanOrEqual(1);
      expect(b.comuna).toBeLessThanOrEqual(15);
    }
  });

  it.each([
    ['el Obelisco', -34.60371, -58.38156, 'San Nicolas'],
    ['Puente de la Mujer', -34.6083, -58.3636, 'Puerto Madero'],
    ['la estación Retiro', -34.5918, -58.3745, 'Retiro'],
    ['el Parque Rivadavia', -34.6182, -58.4357, 'Caballito'],
    ['el Parque Chacabuco', -34.6358, -58.4339, 'Parque Chacabuco'],
    ['Caminito', -34.6385, -58.3625, 'La Boca'],
    ['Av. Corrientes 1234', -34.603939, -58.384222, 'San Nicolas'],
  ])('%s cae en %s', (_nombre, lat, lon, esperado) => {
    expect(barrioDe({ lat, lon }, barrios)?.nombre).toBe(esperado);
  });

  it.each([
    ['Vicente López, del otro lado de la General Paz', -34.5, -58.48],
    ['el Río de la Plata', -34.55, -58.33],
    ['el (0, 0)', 0, 0],
  ])('%s no cae en ningún barrio', (_nombre, lat, lon) => {
    expect(barrioDe({ lat, lon }, barrios)).toBeNull();
  });
});

describe('nombreVisible', () => {
  it.each([
    ['San Nicolas', 'San Nicolás'],
    ['Nuñez', 'Núñez'],
    ['Villa Gral. Mitre', 'Villa General Mitre'],
    ['Villa Del Parque', 'Villa del Parque'],
    ['Palermo', 'Palermo'],
    ['__proto__', '__proto__'],
    ['constructor', 'constructor'],
  ])('%s -> %s', (nombre, visible) => {
    expect(nombreVisible(nombre)).toBe(visible);
  });

  it('el encabezado muestra el nombre bien escrito pero el enlace usa el de BA Data', () => {
    render(<AlquileresEnLaZona barrio="Villa Gral. Mitre" />);
    expect(screen.getByRole('region', { name: 'Alquileres en Villa General Mitre' })).toBeInTheDocument();
    expect(screen.getAllByRole('link')[2]).toHaveAttribute('href', expect.stringContaining('/villa-gral-mitre/'));
  });
});

describe('slugDeBarrio', () => {
  it.each([
    ['Palermo', 'palermo'],
    ['Nuñez', 'nunez'],
    ['San Nicolas', 'san-nicolas'],
    ['Villa Gral. Mitre', 'villa-gral-mitre'],
    ['Villa Del Parque', 'villa-del-parque'],
    ['La Boca', 'la-boca'],
  ])('%s -> %s', (nombre, slug) => {
    expect(slugDeBarrio(nombre)).toBe(slug);
  });
});

describe('enlacesDeAlquiler', () => {
  it('arma los tres enlaces con el formato verificado de cada portal', () => {
    const [zp, ap, ml] = enlacesDeAlquiler('Palermo');
    expect(zp).toEqual({ portal: 'zonaprop', nombre: 'ZonaProp', url: 'https://www.zonaprop.com.ar/departamentos-alquiler-palermo.html' });
    expect(ap).toEqual({ portal: 'argenprop', nombre: 'Argenprop', url: 'https://www.argenprop.com/departamentos/alquiler/palermo' });
    expect(ml).toEqual({
      portal: 'mercadolibre',
      nombre: 'Mercado Libre',
      url: 'https://inmuebles.mercadolibre.com.ar/departamentos/alquiler/capital-federal/palermo/',
    });
  });

  it('sin barrio manda a la búsqueda de toda la Ciudad', () => {
    const urls = enlacesDeAlquiler(null).map((e) => e.url);
    expect(urls).toEqual([
      'https://www.zonaprop.com.ar/departamentos-alquiler-capital-federal.html',
      'https://www.argenprop.com/departamentos/alquiler/capital-federal',
      'https://inmuebles.mercadolibre.com.ar/departamentos/alquiler/capital-federal/',
    ]);
  });

  it('los 48 barrios dan tres enlaces https distintos, solo con letras, números y guiones en el barrio', () => {
    const todos = new Set<string>();
    for (const b of barrios) {
      for (const e of enlacesDeAlquiler(b.nombre)) {
        expect(e.url, b.nombre).toMatch(/^https:\/\/(www\.zonaprop\.com\.ar|www\.argenprop\.com|inmuebles\.mercadolibre\.com\.ar)\/[a-z0-9\-/.]+$/);
        todos.add(e.url);
      }
    }
    expect(todos.size).toBe(48 * 3);
  });

  it('un nombre con caracteres raros no puede colar nada en la URL', () => {
    for (const e of enlacesDeAlquiler('Palermo/../../evil?x=1#"><script>')) {
      expect(new URL(e.url).search).toBe('');
      expect(new URL(e.url).hash).toBe('');
      expect(e.url).not.toMatch(/[<>"?#]/);
    }
  });

  it.each([
    ['Villa Gral. Mitre', ['villa-general-mitre.html', '/villa-general-mitre', '/villa-gral-mitre/']],
    ['La Boca', ['-la-boca.html', '/alquiler/boca', '/la-boca/']],
    ['Nueva Pompeya', ['-alquiler-pompeya.html', '/alquiler/pompeya', '/nueva-pompeya/']],
    ['Villa Santa Rita', ['-villa-santa-rita.html', '/alquiler/barrio-santa-rita', '/santa-rita/']],
  ])('%s: cada portal usa el nombre que ese portal conoce (verificado contra las páginas reales)', (barrio, [zp, ap, ml]) => {
    const [a, b, c] = enlacesDeAlquiler(barrio as string).map((e) => e.url);
    expect(a!.endsWith(zp!)).toBe(true);
    expect(b!.endsWith(ap!)).toBe(true);
    expect(c!.endsWith(ml!)).toBe(true);
  });

  it('cada excepción corresponde a un barrio que existe', () => {
    const slugs = new Set(barrios.map((b) => slugDeBarrio(b.nombre)));
    for (const portal of PORTALES) for (const slug of Object.keys(EXCEPCIONES[portal])) expect(slugs.has(slug), `${portal}: ${slug}`).toBe(true);
  });
});

describe('AlquileresEnLaZona', () => {
  it('muestra tres enlaces que abren en otra pestaña sin pasar la ubicación, y dice que acá no hay avisos', () => {
    render(<AlquileresEnLaZona barrio="Caballito" />);
    const seccion = screen.getByRole('region', { name: 'Alquileres en Caballito' });
    const enlaces = within(seccion).getAllByRole('link');
    expect(enlaces.map((a) => a.textContent)).toEqual([
      expect.stringContaining('ZonaProp'),
      expect.stringContaining('Argenprop'),
      expect.stringContaining('Mercado Libre'),
    ]);
    for (const a of enlaces) {
      expect(a).toHaveAttribute('target', '_blank');
      expect(a.getAttribute('rel')).toContain('noopener');
      expect(a.getAttribute('rel')).toContain('noreferrer');
      expect(a.getAttribute('href')).toContain('caballito');
      expect(a.getAttribute('href')).not.toMatch(/lat|lon|-34\./);
    }
    expect(enlaces[0]).toHaveAccessibleName(/ZonaProp: alquileres en Caballito \(se abre en otra pestaña\)/);
    expect(seccion).toHaveTextContent('Acá no mostramos avisos ni precios');
  });

  it('con un lugar fuera de todo barrio habla de la Ciudad entera', () => {
    render(<AlquileresEnLaZona barrio={null} />);
    expect(screen.getByRole('region', { name: 'Alquileres en la Ciudad' })).toBeInTheDocument();
    expect(screen.getAllByRole('link')[0]).toHaveAttribute('href', 'https://www.zonaprop.com.ar/departamentos-alquiler-capital-federal.html');
  });
});
