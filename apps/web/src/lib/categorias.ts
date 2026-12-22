/**
 * Qué hay alrededor: las categorías de comercios y servicios que se dibujan en el mapa.
 *
 * Salen de la capa `poi` de los mapas vectoriales de OpenFreeMap, que son datos de OpenStreetMap (licencia ODbL): NO son datos
 * oficiales y pueden estar incompletos o desactualizados. La web lo dice donde los muestra.
 * Las claves `clase/subclase` se verificaron contra los mapas reales de Buenos Aires (docs/web.md, "Qué hay alrededor").
 */

export type IdCategoria =
  | 'subte'
  | 'supermercados'
  | 'carnicerias'
  | 'verdulerias'
  | 'panaderias'
  | 'farmacias'
  | 'kioscos'
  | 'bares'
  | 'comer'
  | 'salud'
  | 'educacion'
  | 'bancos'
  | 'plazas';

export interface Categoria {
  id: IdCategoria;
  /** En plural, para los chips y los títulos ("Carnicerías"). */
  nombre: string;
  /** En singular, para la lista y el mapa ("Carnicería"). */
  singular: string;
  /** Variable CSS del color de la categoría (ver tokens.css): se define para cada tema. */
  variable: `--cat-${string}`;
  /** Pictograma en una grilla de 24 x 24 (datos de un `<path>` SVG). */
  icono: string;
  /** Claves `clase/subclase` de la capa `poi` que entran en la categoría. */
  claves: readonly string[];
  /** ¿Se muestra al abrir? Las categorías muy numerosas empiezan apagadas para no tapar el mapa. */
  porDefecto: boolean;
}

export const CATEGORIAS: readonly Categoria[] = [
  {
    id: 'subte',
    nombre: 'Subte',
    singular: 'Estación de subte',
    variable: '--cat-subte',
    // Un tren visto de frente: cuerpo, ventanilla, dos faros y los rieles. Los huecos van en sentido contrario al cuerpo
    // para que se vean con la regla de relleno por defecto.
    icono:
      'M8 3h8a3 3 0 0 1 3 3v9a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3zM7.5 6.5v4a1 1 0 0 0 1 1h7a1 1 0 0 0 1-1v-4a1 1 0 0 0-1-1h-7a1 1 0 0 0-1 1zM8.75 13.25a1.25 1.25 0 1 0 0 2.5 1.25 1.25 0 1 0 0-2.5zM15.25 13.25a1.25 1.25 0 1 0 0 2.5 1.25 1.25 0 1 0 0-2.5zM6.9 19.2h2.1l-1.2 2.4H5.4zM15 19.2h2.1l1.5 2.4h-2.4z',
    claves: ['railway/subway'],
    porDefecto: true,
  },
  {
    id: 'supermercados',
    nombre: 'Supermercados',
    singular: 'Supermercado',
    variable: '--cat-supermercado',
    icono:
      'M7 18c-1.1 0-1.99.9-1.99 2S5.9 22 7 22s2-.9 2-2-.9-2-2-2zM1 2v2h2l3.6 7.59-1.35 2.45c-.16.28-.25.61-.25.96 0 1.1.9 2 2 2h12v-2H7.42c-.14 0-.25-.11-.25-.25l.03-.12.9-1.63h7.45c.75 0 1.41-.41 1.75-1.03l3.58-6.49c.08-.14.12-.31.12-.48 0-.55-.45-1-1-1H5.21l-.94-2H1zm16 16c-1.1 0-1.99.9-1.99 2s.89 2 1.99 2 2-.9 2-2-.9-2-2-2z',
    claves: ['grocery/supermarket'],
    porDefecto: true,
  },
  {
    id: 'carnicerias',
    nombre: 'Carnicerías',
    singular: 'Carnicería',
    variable: '--cat-carniceria',
    // Un cuchillo de carnicero: hoja, mango y el agujero de colgarlo.
    icono: 'M2 7h13a4 4 0 0 1 4 4v3H2V7zm17 3h3v2h-3v-2zM6 10.5a1.5 1.5 0 1 0 0 .01z',
    claves: ['butcher/butcher'],
    porDefecto: true,
  },
  {
    id: 'verdulerias',
    nombre: 'Verdulerías',
    singular: 'Verdulería',
    variable: '--cat-verduleria',
    // Una manzana con su hoja.
    icono: 'M12 7c-1.4-1-3.2-1.2-4.7-.4C5 7.8 4 10.4 4.8 13.6 5.7 17 8 21 10 21c.8 0 1.2-.5 2-.5s1.2.5 2 .5c2 0 4.3-4 5.2-7.4.8-3.2-.2-5.8-2.5-7C15.2 5.8 13.4 6 12 7zm1-1.2c0-2 1.3-3.6 3.4-3.8.1 2-1.2 3.7-3.4 3.8z',
    claves: ['grocery/greengrocer'],
    porDefecto: true,
  },
  {
    id: 'panaderias',
    nombre: 'Panaderías',
    singular: 'Panadería',
    variable: '--cat-panaderia',
    // Un pan lactal.
    icono: 'M6 3a4 4 0 0 0-1 7.9V19a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-8.1A4 4 0 0 0 18 3H6z',
    claves: ['bakery/bakery'],
    porDefecto: true,
  },
  {
    id: 'farmacias',
    nombre: 'Farmacias',
    singular: 'Farmacia',
    variable: '--cat-farmacia',
    icono: 'M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z',
    claves: ['pharmacy/pharmacy'],
    porDefecto: true,
  },
  {
    id: 'kioscos',
    nombre: 'Kioscos y almacenes',
    singular: 'Kiosco o almacén',
    variable: '--cat-kiosco',
    icono: 'M20 4H4v2h16V4zm1 10v-2l-1-5H4l-1 5v2h1v6h10v-6h4v6h2v-6h1zm-9 4H6v-4h6v4z',
    claves: ['shop/convenience', 'shop/kiosk', 'shop/newsagent'],
    porDefecto: false,
  },
  {
    id: 'bares',
    nombre: 'Bares y boliches',
    singular: 'Bar o boliche',
    variable: '--cat-bar',
    icono: 'M21 5V3H3v2l8 9v5H6v2h12v-2h-5v-5l8-9zM7.43 7L5.66 5h12.69l-1.78 2H7.43z',
    claves: ['bar/bar', 'bar/nightclub', 'beer/pub'],
    porDefecto: false,
  },
  {
    id: 'comer',
    nombre: 'Cafés y restaurantes',
    singular: 'Café o restaurante',
    variable: '--cat-comer',
    icono:
      'M11 9H9V2H7v7H5V2H3v7c0 2.12 1.66 3.84 3.75 3.97V22h2.5v-9.03C11.34 12.84 13 11.12 13 9V2h-2v7zm5-3v8h2.5v8H21V2c-2.76 0-5 2.24-5 4z',
    claves: ['cafe/cafe', 'restaurant/restaurant', 'fast_food/fast_food', 'ice_cream/ice_cream'],
    porDefecto: false,
  },
  {
    id: 'salud',
    nombre: 'Salud',
    singular: 'Salud',
    variable: '--cat-salud',
    icono:
      'M19 3H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm-1 11h-4v4h-4v-4H6v-4h4V6h4v4h4v4z',
    claves: ['hospital/hospital', 'hospital/clinic', 'doctors/doctors', 'dentist/dentist'],
    porDefecto: false,
  },
  {
    id: 'educacion',
    nombre: 'Escuelas y universidades',
    singular: 'Educación',
    variable: '--cat-educacion',
    icono: 'M5 13.18v4L12 21l7-3.82v-4L12 17l-7-3.82zM12 3L1 9l11 6 9-4.91V17h2V9L12 3z',
    claves: ['school/school', 'school/kindergarten', 'college/college', 'college/university'],
    porDefecto: false,
  },
  {
    id: 'bancos',
    nombre: 'Bancos y cajeros',
    singular: 'Banco o cajero',
    variable: '--cat-banco',
    icono: 'M4 10v7h3v-7H4zm6 0v7h3v-7h-3zM2 22h19v-3H2v3zm14-12v7h3v-7h-3zm-4.5-9L2 6v2h19V6l-9.5-5z',
    claves: ['bank/bank', 'atm/atm'],
    porDefecto: false,
  },
  {
    id: 'plazas',
    nombre: 'Plazas y parques',
    singular: 'Plaza o parque',
    variable: '--cat-plaza',
    icono: 'M17 12h2L12 2 5.05 12H7l-3.9 6h6.92v4h3.96v-4H21l-4-6z',
    claves: ['park/park', 'dog_park/dog_park', 'playground/playground'],
    porDefecto: false,
  },
];

const POR_CLAVE: ReadonlyMap<string, Categoria> = new Map(CATEGORIAS.flatMap((c) => c.claves.map((k) => [k, c] as const)));

export const categoriaPorId = (id: string): Categoria | undefined => CATEGORIAS.find((c) => c.id === id);

/** La categoría de una feature de la capa `poi`, o `null` si no nos interesa (paradas de colectivo, bolardos, oficinas…). */
export function categoriaDe(propiedades: { class?: unknown; subclass?: unknown }): Categoria | null {
  if (typeof propiedades.class !== 'string' || typeof propiedades.subclass !== 'string') return null;
  return POR_CLAVE.get(`${propiedades.class}/${propiedades.subclass}`) ?? null;
}

export const CATEGORIAS_POR_DEFECTO: readonly IdCategoria[] = CATEGORIAS.filter((c) => c.porDefecto).map((c) => c.id);
