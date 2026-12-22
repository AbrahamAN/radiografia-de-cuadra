import { useEffect, useId, useState, type FormEvent } from 'react';
import { IconoLupa } from './Iconos';

export const MAXIMO_DIRECCION = 200;

export interface CampoDireccionProps {
  valorInicial?: string;
  onEnviar: (direccion: string) => void;
  deshabilitado?: boolean;
}

/**
 * Se valida antes de enviar: un campo vacío (o de solo espacios) no llama a la API.
 * Enter envía. `maxLength` evita el PARAMETRO_INVALIDO por texto demasiado largo.
 */
export function CampoDireccion({ valorInicial = '', onEnviar, deshabilitado = false }: CampoDireccionProps) {
  const [valor, setValor] = useState(valorInicial);
  // Si la dirección de la URL cambia (atrás, un ejemplo, un enlace), el campo la sigue; no se vuelve a crear, para no perder el foco.
  useEffect(() => setValor(valorInicial), [valorInicial]);
  const [error, setError] = useState<string | null>(null);
  const idCampo = useId();
  const idError = useId();

  function enviar(e: FormEvent): void {
    e.preventDefault();
    const limpio = valor.trim().replace(/\s+/g, ' ');
    if (limpio === '') {
      setError('Escribí una dirección, por ejemplo "Av. Corrientes 1234".');
      return;
    }
    setError(null);
    onEnviar(limpio);
  }

  return (
    <form onSubmit={enviar} noValidate className="flex flex-col gap-1" role="search" aria-label="Buscar una dirección">
      <label htmlFor={idCampo} className="sr-only">
        Dirección en la Ciudad de Buenos Aires
      </label>
      <div className="flex items-center rounded-full border border-borde-ui bg-superficie pl-4 pr-1 focus-within:outline-3 focus-within:outline-offset-2 focus-within:outline-acento">
        <IconoLupa className="h-5 w-5 shrink-0 text-atenuado" />
        <input
          id={idCampo}
          name="direccion"
          type="text"
          value={valor}
          maxLength={MAXIMO_DIRECCION}
          autoComplete="off"
          enterKeyHint="search"
          placeholder="Buscar una dirección"
          aria-invalid={error !== null}
          aria-describedby={error ? idError : undefined}
          disabled={deshabilitado}
          onChange={(e) => {
            setValor(e.target.value);
            if (error) setError(null);
          }}
          // El foco lo muestra el contenedor (focus-within): el campo no dibuja su propio borde dentro del pill.
          className="min-h-11 w-full min-w-0 flex-1 border-0 bg-transparent px-3 py-2 text-base text-tinta outline-none placeholder:text-atenuado"
        />
        <button
          type="submit"
          disabled={deshabilitado}
          aria-label="Ver informe"
          className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-acento text-sobre-acento hover:brightness-110 disabled:opacity-60"
        >
          <IconoLupa />
        </button>
      </div>
      <p id={idError} role="alert" className="m-0 px-3 text-sm font-medium text-tinta">
        {error}
      </p>
    </form>
  );
}
