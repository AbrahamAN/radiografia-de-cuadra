import type { Informe } from '@radiografia/dominio/contrato';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ErrorDeApi, pedirInforme, type OpcionesPedido } from './cliente';

export interface EstadoInforme {
  /** Qué pasa ahora. Con `cargando` y un `informe` previo se sigue mostrando el anterior, atenuado. */
  estado: 'cargando' | 'listo' | 'error';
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
 * (un AbortError no es un error) y conserva el último informe bueno mientras llega el nuevo,
 * así el foco del selector de radio no se pierde.
 */
export function useInforme(direccion: string, radio: number, pedir: Pedir = pedirInforme, urlBase = ''): EstadoInforme {
  const [estado, setEstado] = useState<EstadoInforme['estado']>('cargando');
  const [informe, setInforme] = useState<Informe | null>(null);
  const [error, setError] = useState<ErrorDeApi | null>(null);
  const [lento, setLento] = useState(false);
  const [intento, setIntento] = useState(0);
  const ultimaDireccion = useRef<string | null>(null);

  useEffect(() => {
    // Sin dirección no hay nada que pedir (la pantalla redirige a la portada).
    if (direccion === '') return;
    const control = new AbortController();
    // Otra dirección: el informe anterior ya no corresponde. Mismo texto con otro radio: se conserva.
    if (ultimaDireccion.current !== direccion) {
      setInforme(null);
      ultimaDireccion.current = direccion;
    }
    setEstado('cargando');
    setError(null);
    setLento(false);
    const aviso = setTimeout(() => setLento(true), AVISO_LENTO_MS);

    pedir({ direccion, radio, senal: control.signal, urlBase })
      .then((resultado) => {
        // Si lo reemplazó otro pedido, su respuesta (aunque llegue después) no puede pisar a la del nuevo.
        if (control.signal.aborted) return;
        setInforme(resultado);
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
  }, [direccion, radio, intento, pedir, urlBase]);

  const reintentar = useCallback(() => setIntento((n) => n + 1), []);
  return { estado, informe, error, lento, reintentar };
}
