const MINUSCULAS = new Set(['de', 'del', 'la', 'las', 'los', 'el', 'y', 'e']);

/**
 * La API devuelve la dirección normalizada por USIG en mayúsculas y con el sufijo ", CABA"
 * ("CORRIENTES AV. 1234, CABA"). Para el título se muestra en formato de título y sin el sufijo.
 */
export function tituloDeDireccion(normalizada: string): string {
  const sinSufijo = normalizada.replace(/,\s*CABA\s*$/i, '').trim();
  return sinSufijo
    .toLowerCase()
    .split(/(\s+)/)
    .map((trozo, i) => {
      if (/^\s+$/.test(trozo) || trozo === '') return trozo;
      if (i > 0 && MINUSCULAS.has(trozo.replace(/[.,]/g, ''))) return trozo;
      return trozo.replace(/^(\p{L})/u, (letra) => letra.toLocaleUpperCase('es-AR'));
    })
    .join('');
}

export const formatoNumero = (n: number): string => n.toLocaleString('es-AR');

export const formatoPorcentaje = (n: number): string =>
  n.toLocaleString('es-AR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** AAAA-MM-DD a "8 de diciembre de 2026". Si no se puede leer, devuelve el texto original. */
export function fechaLarga(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!m) return iso;
  const fecha = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return fecha.toLocaleDateString('es-AR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
}
