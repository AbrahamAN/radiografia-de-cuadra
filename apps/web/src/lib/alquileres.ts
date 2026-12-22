/**
 * Enlaces a las búsquedas de alquileres de los portales, ya filtradas por barrio. No usamos ninguna API de los portales ni
 * mostramos sus avisos: la web solo manda a la persona a su búsqueda. El único dato que sale de acá es el nombre del barrio.
 *
 * Los formatos de enlace y el nombre que cada portal usa para cada barrio se verificaron con las páginas reales (docs/fuentes.md,
 * "Alquileres"). Un barrio mal escrito no da error en un portal: lo manda a una búsqueda de texto o a toda la Ciudad. Por eso
 * cada excepción está escrita acá y un test comprueba que los 48 barrios de BA Data tengan su enlace.
 */

export type IdPortal = 'zonaprop' | 'argenprop' | 'mercadolibre';

export interface EnlaceDeAlquiler {
  portal: IdPortal;
  nombre: string;
  url: string;
}

const NOMBRES: Record<IdPortal, string> = { zonaprop: 'ZonaProp', argenprop: 'Argenprop', mercadolibre: 'Mercado Libre' };

/** "Villa Gral. Mitre" → "villa-gral-mitre", "Nuñez" → "nunez". */
export function slugDeBarrio(nombre: string): string {
  return nombre
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\./g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

/**
 * Los barrios que un portal llama distinto del nombre de BA Data (ya pasados por `slugDeBarrio`).
 * Se llena con lo verificado contra cada portal.
 */
export const EXCEPCIONES: Record<IdPortal, Readonly<Record<string, string>>> = {
  zonaprop: { 'villa-gral-mitre': 'villa-general-mitre', 'nueva-pompeya': 'pompeya' },
  // En Argenprop, "nueva-pompeya" y "villa-santa-rita" mandan a Santa Fe y a Córdoba, y "la-boca" a todo el país.
  argenprop: {
    'villa-gral-mitre': 'villa-general-mitre',
    'la-boca': 'boca',
    'nueva-pompeya': 'pompeya',
    'villa-santa-rita': 'barrio-santa-rita',
  },
  // Mercado Libre manda un nombre que no conoce a una búsqueda de texto, sin avisar: "villa-santa-rita" no existe, es "santa-rita".
  mercadolibre: { 'villa-santa-rita': 'santa-rita' },
};

const BASE: Record<IdPortal, (slug: string) => string> = {
  zonaprop: (s) => `https://www.zonaprop.com.ar/departamentos-alquiler-${s}.html`,
  argenprop: (s) => `https://www.argenprop.com/departamentos/alquiler/${s}`,
  mercadolibre: (s) => `https://inmuebles.mercadolibre.com.ar/departamentos/alquiler/capital-federal/${s}/`,
};

/** Toda la Ciudad: cuando no se sabe el barrio (un punto sobre el río o sobre el límite). */
const CIUDAD: Record<IdPortal, string> = {
  zonaprop: 'https://www.zonaprop.com.ar/departamentos-alquiler-capital-federal.html',
  argenprop: 'https://www.argenprop.com/departamentos/alquiler/capital-federal',
  mercadolibre: 'https://inmuebles.mercadolibre.com.ar/departamentos/alquiler/capital-federal/',
};

export const PORTALES: readonly IdPortal[] = ['zonaprop', 'argenprop', 'mercadolibre'];

/** Los tres enlaces para un barrio; con `null`, a la búsqueda de toda la Ciudad. */
export function enlacesDeAlquiler(barrio: string | null): EnlaceDeAlquiler[] {
  return PORTALES.map((portal) => {
    if (barrio === null) return { portal, nombre: NOMBRES[portal], url: CIUDAD[portal] };
    const slug = slugDeBarrio(barrio);
    return { portal, nombre: NOMBRES[portal], url: BASE[portal](EXCEPCIONES[portal][slug] ?? slug) };
  });
}
