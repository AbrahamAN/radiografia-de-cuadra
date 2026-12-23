import type { Punto } from '@radiografia/dominio/contrato';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { claveDeConsulta, type Consulta } from '../api/consulta';
import { estaEnLaCiudad, puntoDeUrl, redondearPunto } from './lugar-elegido';
import { MAXIMO_DIRECCION_URL, radioDeUrl } from './url';

export const ESPERA_RADIO_MS = 300;

export interface Seleccion {
  /** Lo que hay que pedirle a la API; `null` si todavía no se eligió nada (o el enlace no sirve). */
  consulta: Consulta | null;
  /** El punto elegido en el mapa, si la selección es un punto. */
  punto: Punto | null;
  /** La dirección buscada ('' si la selección es un punto o no hay). */
  direccion: string;
  /** La dirección de la URL pasa de 200 caracteres: se avisa en lugar de recortarla (se mostraría el informe de otra). */
  demasiadoLarga: boolean;
  /** La URL trae `lat` o `lon` pero no un punto válido. */
  enlaceInvalido: boolean;
  /** El radio de la URL (el que se pidió). */
  radio: number;
  /** El radio que muestra el selector: sigue a la persona al instante y a la URL 300 ms después. */
  radioElegido: number;
  elegirRadio: (radio: number) => void;
  /** Cómo se eligió el lugar: una búsqueda encuadra el círculo; un clic no mueve el mapa más de lo necesario. */
  origen: 'busqueda' | 'mapa';
  /** Un aviso para la persona (un clic fuera de la Ciudad), o `null`. */
  aviso: string | null;
  buscarDireccion: (texto: string) => void;
  elegirPunto: (punto: Punto) => void;
}

/**
 * La selección de la persona (qué lugar y qué radio) y las acciones para cambiarla. La URL es la fuente de verdad: se puede
 * compartir, recargar y usar el botón atrás; este hook la lee, la valida y la escribe.
 */
export function useSeleccion(): Seleccion {
  const [params, setParams] = useSearchParams();
  const [aviso, setAviso] = useState<string | null>(null);
  const [origen, setOrigen] = useState<'busqueda' | 'mapa'>('busqueda');

  const escrita = (params.get('direccion') ?? '').trim().replace(/\s+/g, ' ');
  const punto = puntoDeUrl(params.get('lat'), params.get('lon'));
  const demasiadoLarga = punto === null && escrita.length > MAXIMO_DIRECCION_URL;
  const direccion = punto !== null || demasiadoLarga ? '' : escrita;
  const enlaceInvalido = (params.has('lat') || params.has('lon')) && punto === null && direccion === '';
  const consulta: Consulta | null = punto ? { tipo: 'punto', punto } : direccion !== '' ? { tipo: 'direccion', direccion } : null;

  // `consulta` es un objeto nuevo en cada render: los efectos dependen de su clave, que solo cambia si cambia el lugar.
  const clave = consulta ? claveDeConsulta(consulta) : null;
  const { radio, valido } = radioDeUrl(params.get('radio'));
  const [radioElegido, setRadioElegido] = useState(radio);

  /** Los parámetros de la selección actual con otro radio: la URL manda y se puede compartir. */
  const paramsConRadio = (r: number): Record<string, string> =>
    punto ? { lat: String(punto.lat), lon: String(punto.lon), radio: String(r) } : { direccion, radio: String(r) };

  // La URL manda: si cambia (atrás, adelante, enlace), el selector la sigue.
  useEffect(() => setRadioElegido(radio), [radio]);

  // Un radio inválido en la URL se corrige con `replace`, para que "atrás" no vuelva a una URL inválida.
  useEffect(() => {
    if (!valido && clave !== null) setParams(paramsConRadio(radio), { replace: true });
  }, [valido, clave, radio]);

  // Cada cambio de radio espera 300 ms antes de pedir: cuenta contra el límite de uso aunque la API responda desde caché.
  useEffect(() => {
    if (radioElegido === radio || clave === null) return;
    const espera = setTimeout(() => setParams(paramsConRadio(radioElegido)), ESPERA_RADIO_MS);
    return () => clearTimeout(espera);
  }, [radioElegido, radio, clave]);

  return {
    consulta,
    punto,
    direccion,
    demasiadoLarga,
    enlaceInvalido,
    radio,
    radioElegido,
    elegirRadio: setRadioElegido,
    origen,
    aviso,
    buscarDireccion(texto) {
      setAviso(null);
      setOrigen('busqueda');
      setParams({ direccion: texto, radio: String(radioElegido) });
    },
    elegirPunto(crudo) {
      const p = redondearPunto(crudo);
      if (!estaEnLaCiudad(p)) {
        // No se le pregunta a la API: el contorno ya lo dice y así no se gasta uno de los 20 pedidos por minuto.
        setAviso('Ese lugar está fuera de la Ciudad de Buenos Aires. Elegí uno adentro del contorno.');
        return;
      }
      setAviso(null);
      setOrigen('mapa');
      setParams({ lat: String(p.lat), lon: String(p.lon), radio: String(radioElegido) });
    },
  };
}
