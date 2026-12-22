import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ChipsDeCategorias } from '../src/componentes/ChipsDeCategorias';
import { CATEGORIAS } from '../src/lib/categorias';

describe('ChipsDeCategorias: el estado visual', () => {
  it('un chip apagado no cambia de fondo al apuntarlo ni pasa por una transición de color (se veía un fondo raro)', () => {
    render(<ChipsDeCategorias activas={['subte']} onAlternar={() => undefined} />);
    const apagado = screen.getByRole('button', { name: /^Supermercados/ });
    const prendido = screen.getByRole('button', { name: /^Subte/ });
    expect(apagado.className).not.toMatch(/hover:bg-/);
    expect(apagado.className).not.toMatch(/transition/);
    expect(prendido.className).not.toMatch(/transition/);
    expect(apagado.className).toContain('bg-superficie');
    expect(prendido.className).toContain('bg-acento-suave');
  });

  it('hay un chip por categoría y cada uno dice si está prendido', () => {
    render(<ChipsDeCategorias activas={['subte', 'farmacias']} onAlternar={() => undefined} />);
    expect(screen.getAllByRole('button')).toHaveLength(CATEGORIAS.length);
    expect(screen.getAllByRole('button', { pressed: true })).toHaveLength(2);
  });
});
