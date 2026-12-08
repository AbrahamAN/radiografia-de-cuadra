/**
 * Los mismos valores de `tokens.css`, en TypeScript, para el catálogo (muestras y contraste calculado).
 * `test/tokens.test.ts` compara este archivo con el CSS: si divergen, falla.
 */
export type NombreDeToken =
  | 'papel'
  | 'superficie'
  | 'hundido'
  | 'tinta'
  | 'atenuado'
  | 'borde'
  | 'borde-ui'
  | 'acento'
  | 'sobre-acento'
  | 'acento-suave'
  | 'acento-medio';

export const TOKENS: Record<'claro' | 'oscuro', Record<NombreDeToken, string>> = {
  claro: {
    papel: '#faf7f2',
    superficie: '#ffffff',
    hundido: '#f1ece3',
    tinta: '#26221e',
    atenuado: '#5f564c',
    borde: '#d8cfc2',
    'borde-ui': '#857a6c',
    acento: '#1d5a6b',
    'sobre-acento': '#ffffff',
    'acento-suave': '#e3eef0',
    'acento-medio': '#99b5bc',
  },
  oscuro: {
    papel: '#1a1714',
    superficie: '#24201c',
    hundido: '#14110f',
    tinta: '#f1ece4',
    atenuado: '#b3a99c',
    borde: '#3a342d',
    'borde-ui': '#8b8073',
    acento: '#7cc3d4',
    'sobre-acento': '#10252b',
    'acento-suave': '#1f3a42',
    'acento-medio': '#497884',
  },
};

export type TipoDePar = 'texto' | 'interfaz';

/** Pares que se verifican y el mínimo que exige cada tipo (WCAG: texto 4,5:1; elementos de interfaz 3:1). */
export const PARES: readonly { primero: NombreDeToken; sobre: NombreDeToken; tipo: TipoDePar; uso: string }[] = [
  { primero: 'tinta', sobre: 'papel', tipo: 'texto', uso: 'Texto principal sobre el fondo' },
  { primero: 'tinta', sobre: 'superficie', tipo: 'texto', uso: 'Texto principal sobre una tarjeta' },
  { primero: 'tinta', sobre: 'hundido', tipo: 'texto', uso: 'Texto principal sobre una zona hundida' },
  { primero: 'atenuado', sobre: 'papel', tipo: 'texto', uso: 'Texto secundario sobre el fondo' },
  { primero: 'atenuado', sobre: 'superficie', tipo: 'texto', uso: 'Texto secundario sobre una tarjeta' },
  { primero: 'atenuado', sobre: 'hundido', tipo: 'texto', uso: 'Texto secundario sobre una zona hundida' },
  { primero: 'acento', sobre: 'papel', tipo: 'texto', uso: 'Enlaces sobre el fondo' },
  { primero: 'acento', sobre: 'superficie', tipo: 'texto', uso: 'Enlaces sobre una tarjeta' },
  { primero: 'acento', sobre: 'hundido', tipo: 'texto', uso: 'Enlaces sobre una zona hundida' },
  { primero: 'sobre-acento', sobre: 'acento', tipo: 'texto', uso: 'Texto de un botón primario' },
  { primero: 'tinta', sobre: 'acento-suave', tipo: 'texto', uso: 'Texto sobre un fondo de acento suave' },
  { primero: 'borde-ui', sobre: 'superficie', tipo: 'interfaz', uso: 'Borde de campos, botones y selectores' },
  { primero: 'borde-ui', sobre: 'papel', tipo: 'interfaz', uso: 'Borde de un control sobre el fondo' },
  { primero: 'acento', sobre: 'superficie', tipo: 'interfaz', uso: 'Anillo de foco y barras de datos' },
];

export const MINIMO: Record<TipoDePar, number> = { texto: 4.5, interfaz: 3 };
