import type { Punto } from '@radiografia/dominio/contrato';
import { useEffect, useState } from 'react';
import { barrioDe, type Barrio } from './barrios';

/**
 * El barrio donde cae el lugar elegido. Los 48 barrios (36 kB) se bajan recién cuando hay un lugar: la primera pantalla no los paga.
 * `undefined`: todavía no se sabe. `null`: no cae en ningún barrio (el río, un punto sobre el límite de la Ciudad).
 * Si no se pueden bajar, se trata como "ningún barrio": los botones de alquiler van a la búsqueda de toda la Ciudad.
 */
export function useBarrio(lugar: Punto | null): string | null | undefined {
  const [barrios, setBarrios] = useState<Barrio[] | null>(null);
  const hayLugar = lugar !== null;

  useEffect(() => {
    if (!hayLugar || barrios !== null) return;
    let cancelado = false;
    import('../contorno/barrios.json').then(
      (m) => !cancelado && setBarrios(m.default as unknown as Barrio[]),
      () => !cancelado && setBarrios([]),
    );
    return () => {
      cancelado = true;
    };
  }, [hayLugar, barrios]);

  return lugar && barrios ? (barrioDe(lugar, barrios)?.nombre ?? null) : undefined;
}
