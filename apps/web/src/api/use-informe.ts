import type { Informe, Punto } from '@radiografia/dominio/contrato';
import { useCallback, useEffect, useState } from 'react';
import { ErrorDeApi, pedirInforme, type OpcionesPedido } from './cliente';

export interface EstadoInforme {
  /** Qué pasa ahora. Con `cargando` y un `informe` previo de la misma dirección se sigue mostrando, atenuado. */
  estado: 'cargando' | 'listo' | 'error';
  /** Solo el informe de la dirección que se está mirando: nunca el de la anterior, ni por un instante. */
  informe: Informe | null;
  error: ErrorDeApi | null;
  /** Pasaron 4 s sin respuesta: el servidor puede estar despertando. */
  lento: boolean;
  reintentar: () => void;
}

export const AVISO_LENTO_MS = 4_000;

type Pedir = (opciones: OpcionesPedido) => Promise<Informe>;

/**
 * Pide el informe de una dirección y radio. Cancela el pedido anterior al cambiar cualquiera de los dos
 * (un AbortError no es un error) y conserva el último informe bueno de la MISMA dirección mientras llega el nuevo,
 * así el foco del selector de radio no se pierde. Con una dirección vacía no pide nada.
 *
 * El informe se guarda junto con la dirección a la que pertenece y se devuelve solo si coincide con la actual:
 * así, al cambiar de dirección, nunca se ve ni un instante el título y los números de la anterior.
 */
export function useInforme(consulta: string | Punto, radio: number, pedir: Pedir = pedirInforme, urlBase?: string): EstadoInforme {
  // Una dirección y un punto del mapa se distinguen por su clave; el texto vacío es "no hay nada que pedir".
  const direccion = typeof consulta === 'string' ? consulta : '';
  const punto = typeof consulta === 'string' ? undefined : consulta;
  const clave = typeof consulta === 'string' ? consulta : `${consulta.lat},${consulta.lon}`;
  const [guardado, setGuardado] = useState<{ clave: string; informe: Informe } | null>(null);
  const [estado, setEstado] = useState<EstadoInforme['estado']>('cargando');
  const [error, setError] = useState<ErrorDeApi | null>(null);
  const [lento, setLento] = useState(false);
  const [intento, setIntento] = useState(0);

  useEffect(() => {
    // Sin dirección no hay nada que pedir (la pantalla redirige a la portada).
    if (clave === '') return;
    const control = new AbortController();
    setEstado('cargando');
    setError(null);
    setLento(false);
    const aviso = setTimeout(() => setLento(true), AVISO_LENTO_MS);

    pedir({ direccion, ...(punto ? { punto } : {}), radio, senal: control.signal, ...(urlBase === undefined ? {} : { urlBase }) })
      .then((resultado) => {
        // Si lo reemplazó otro pedido, su respuesta (aunque llegue después) no puede pisar a la del nuevo.
        if (control.signal.aborted) return;
        setGuardado({ clave, informe: resultado });
        setEstado('listo');
      })
      .catch((e: unknown) => {
        if (control.signal.aborted) return; // lo reemplazó otro pedido o se salió de la pantalla
        setError(e instanceof ErrorDeApi ? e : new ErrorDeApi('ERROR_INTERNO'));
        setEstado('error');
      })
      .finally(() => {
        clearTimeout(aviso);
        if (!control.signal.aborted) setLento(false);
      });

    return () => {
      control.abort();
      clearTimeout(aviso);
    };
    // `direccion` y `punto` salen de `clave`: depender de la clave evita pedir de nuevo cuando solo cambia la identidad del objeto.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clave, radio, intento, pedir, urlBase]);

  const reintentar = useCallback(() => setIntento((n) => n + 1), []);
  const informe = guardado !== null && guardado.clave === clave ? guardado.informe : null;
  return { estado, informe, error, lento, reintentar };
}
