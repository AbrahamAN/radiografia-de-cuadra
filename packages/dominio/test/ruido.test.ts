import { describe, expect, it } from 'vitest';
import { categoriaDePrestacion, contarRuido, prepararRuido, reclamoDesdePlano, type Reclamo } from '../src';

describe('categoriaDePrestacion', () => {
  it.each([
    ['Ruidos molestos provenientes de fuentes fijas de establecimientos que ejerzan actividades económicas.', 'fuentes_fijas_comerciales'],
    ['Ruidos molestos provenientes de fuentes fijas de establecimientos que ejerzan actividades econ�micas.', 'fuentes_fijas_comerciales'],
    ['RUIDOS MOLESTOS Y VIBRACIONES PROVENIENTES DE FUENTES FIJAS DE ESTABLECIMIENTOS QUE EJERZAN ACTIVIDADES ECONÓMICAS', 'fuentes_fijas_comerciales'],
    ['Ruidos Molestos y Vibraciones proveniente de fuentes fijas de establecimientos que NO ejerzan actividades económicas y fuentes móviles', 'fuentes_fijas_no_comerciales_y_moviles'],
    ['Ruidos Molestos proveniente de fuentes fijas de establecimientos que NO ejerzan actividades económicas y fuentes móviles.', 'fuentes_fijas_no_comerciales_y_moviles'],
    ['Vibraciones', 'vibraciones'],
    ['(INACTIVA) Ruidos molestos y vibraciones', 'ruido_general_historico'],
  ])('%s', (prestacion, esperada) => {
    expect(categoriaDePrestacion(prestacion)).toBe(esperada);
  });

  it.each([
    'Ajuste de chapa metálica por ruidos molestos en calle',
    'CHAPA METÁLICA: Ajuste por ruidos molestos',
    'Consulta técnica sobre tramites de inscripción en el registro de actividades catalogadas como potencialmente contaminantes por ruidos y vibraciones (RAC)',
    'Recolección de residuos fuera del contenedor',
    'Derrame de líquidos peligrosos / industriales',
  ])('no cuenta como ruido: %s', (prestacion) => {
    expect(categoriaDePrestacion(prestacion)).toBeNull();
  });
});

describe('reclamoDesdePlano', () => {
  it('convierte x,y planos a lon,lat', () => {
    const r = reclamoDesdePlano('x', '2025-03-01', 102710.892, 101340.3936);
    expect(r.punto?.lat).toBeCloseTo(-34.617183, 4);
    expect(r.punto?.lon).toBeCloseTo(-58.433742, 4);
  });

  it('sin coordenada queda sin punto', () => {
    expect(reclamoDesdePlano('x', '2025-03-01', null, null).punto).toBeNull();
    expect(reclamoDesdePlano('x', '2025-03-01', Number.NaN, 1).punto).toBeNull();
  });
});

describe('prepararRuido y contarRuido', () => {
  const comercial = 'Ruidos molestos provenientes de fuentes fijas de establecimientos que ejerzan actividades económicas.';
  const noComercial = 'Ruidos Molestos y Vibraciones proveniente de fuentes fijas de establecimientos que NO ejerzan actividades económicas y fuentes móviles';
  const cerca = { lat: -34.6005, lon: -58.4 };
  const centro = { lat: -34.6, lon: -58.4 };

  const reclamos: Reclamo[] = [
    { prestacion: comercial, fechaIngreso: '2025-01-01', punto: cerca },
    { prestacion: noComercial, fechaIngreso: '2025-12-31', punto: cerca },
    { prestacion: comercial, fechaIngreso: '2024-12-31', punto: cerca }, // fuera de la ventana
    { prestacion: comercial, fechaIngreso: '2026-01-01', punto: cerca }, // fuera de la ventana
    { prestacion: comercial, fechaIngreso: '2025-06-01', punto: null }, // sin ubicación
    { prestacion: 'CHAPA METÁLICA: Ajuste por ruidos molestos', fechaIngreso: '2025-06-01', punto: cerca },
  ];

  it('filtra por ventana, categoría y ubicación', () => {
    const u = prepararRuido(reclamos);
    expect(u.filas).toBe(3);
    expect(u.sinUbicacion).toBe(1);
    expect(u.validos).toHaveLength(2);
  });

  it('cuenta por categoría dentro del radio', () => {
    const { validos } = prepararRuido(reclamos);
    const c = contarRuido(validos, centro, 300);
    expect(c.total).toBe(2);
    expect(c.porCategoria).toEqual({
      fuentes_fijas_comerciales: 1,
      fuentes_fijas_no_comerciales_y_moviles: 1,
    });
    expect(contarRuido(validos, centro, 10).total).toBe(0);
  });

  it('con la ventana 2025 la categoría vibraciones no aparece', () => {
    const { validos } = prepararRuido(reclamos);
    expect(contarRuido(validos, centro, 500).porCategoria.vibraciones).toBeUndefined();
  });
});
