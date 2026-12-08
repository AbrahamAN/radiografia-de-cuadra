import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import type { ErrorDeApi } from '../api/cliente';
import { MENSAJES_DE_ERROR } from '../api/mensajes';
import { ESPERA_POR_DEFECTO_S, segundosHasta } from '../lib/cuenta-regresiva';
import { Boton } from './Boton';

/** Cuenta regresiva contra un instante límite (no restando de a uno): no se atrasa en pestañas en segundo plano. */
export function useCuentaRegresiva(segundos: number, ahora: () => number = Date.now): number {
  const limite = useRef(ahora() + segundos * 1000);
  const [restante, setRestante] = useState(segundos);
  useEffect(() => {
    limite.current = ahora() + segundos * 1000;
    setRestante(segundos);
    const reloj = setInterval(() => {
      const r = segundosHasta(limite.current, ahora());
      setRestante(r);
      if (r === 0) clearInterval(reloj);
    }, 250);
    return () => clearInterval(reloj);
  }, [segundos, ahora]);
  return restante;
}

export interface EstadoErrorProps {
  error: ErrorDeApi;
  onReintentar: () => void;
}

/**
 * Título, explicación y una acción. El código de la API nunca se muestra.
 * Solo el título y la explicación están en la región de alerta: la cuenta regresiva del botón cambia cada segundo
 * y, adentro de una alerta, un lector de pantalla la volvería a leer entera en cada cambio.
 */
export function EstadoError({ error, onReintentar }: EstadoErrorProps) {
  const { titulo, explicacion, accion } = MENSAJES_DE_ERROR[error.codigo];
  const espera = useCuentaRegresiva(error.reintentarEnSegundos ?? ESPERA_POR_DEFECTO_S);
  const esperando = accion === 'esperar' && espera > 0;

  return (
    <div className="flex flex-col gap-3 rounded-tarjeta border border-borde-ui bg-superficie p-5">
      <div role="alert" className="flex flex-col gap-3">
        <h2 className="m-0 text-xl font-semibold text-tinta">{titulo}</h2>
        <p className="m-0 text-base text-atenuado">{explicacion}</p>
        {error.codigo === 'DIRECCION_NO_ENCONTRADA' && error.message && (
          <p className="m-0 text-sm text-atenuado">Respuesta del servicio de direcciones: {error.message}</p>
        )}
      </div>
      <div className="flex flex-wrap gap-3">
        {accion === 'reintentar' && <Boton onClick={onReintentar}>Reintentar</Boton>}
        {accion === 'esperar' && (
          <Boton onClick={onReintentar} disabled={esperando}>
            {esperando ? `Probar de nuevo en ${espera} s` : 'Probar de nuevo'}
          </Boton>
        )}
        {(accion === 'ejemplos' || accion === 'volver') && (
          <Link
            to="/"
            className="inline-flex min-h-11 items-center rounded-control bg-acento px-4 py-2 font-semibold text-sobre-acento no-underline"
          >
            {accion === 'ejemplos' ? 'Probar con un ejemplo' : 'Volver al buscador'}
          </Link>
        )}
      </div>
    </div>
  );
}
