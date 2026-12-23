import type { Informe } from '@radiografia/dominio/contrato';
import { useCallback, useEffect, useState } from 'react';
import { ErrorDeApi, pedirInforme, type OpcionesPedido } from './cliente';
import { claveDeConsulta, type Consulta } from './consulta';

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

/** Lo que `pedirInforme` necesita saber del lugar: la dirección, o el punto del mapa. */
const lugarDe = (consulta: Consulta): Pick<OpcionesPedido, 'direccion' | 'punto'> =>
  consulta.tipo === 'punto' ? { direccion: '', punto: consulta.punto } : { direccion: consulta.direccion };

/**
 * Pide el informe de una consulta (una dirección o un punto del mapa) y un radio. Cancela el pedido anterior al cambiar
 * cualquiera de los dos (un AbortError no es un error) y conserva el último informe bueno de la MISMA consulta mientras llega
 * el nuevo, así el foco del selector de radio no se pierde. Sin consulta no pide nada.
 *
 * El informe se guarda junto con la consulta a la que pertenece y se devuelve solo si coincide con la actual:
 * así, al cambiar de lugar, nunca se ve ni un instante el título y los números del anterior.
 */
export function useInforme(consulta: Consulta | null, radio: number, pedir: Pedir = pedirInforme, urlBase?: string): EstadoInforme {
  // `consulta` es un objeto nuevo en cada render; lo que decide si hay que pedir de nuevo es su clave.
  const clave = consulta ? claveDeConsulta(consulta) : '';
  const [guardado, setGuardado] = useState<{ clave: string; informe: Informe } | null>(null);
  const [estado, setEstado] = useState<EstadoInforme['estado']>('cargando');
  const [error, setError] = useState<ErrorDeApi | null>(null);
  const [lento, setLento] = useState(false);
  const [intento, setIntento] = useState(0);

  useEffect(() => {
    // Sin consulta no hay nada que pedir.
    if (!consulta) return;
    const control = new AbortController();
    setEstado('cargando');
    setError(null);
    setLento(false);
    const aviso = setTimeout(() => setLento(true), AVISO_LENTO_MS);

    pedir({ ...lugarDe(consulta), radio, senal: control.signal, ...(urlBase === undefined ? {} : { urlBase }) })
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
  }, [clave, radio, intento, pedir, urlBase]);

  const reintentar = useCallback(() => setIntento((n) => n + 1), []);
  const informe = guardado !== null && guardado.clave === clave ? guardado.informe : null;
  return { estado, informe, error, lento, reintentar };
}
