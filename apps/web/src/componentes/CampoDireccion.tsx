import { useEffect, useId, useState, type FormEvent } from 'react';
import { Boton } from './Boton';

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
    <form onSubmit={enviar} noValidate className="flex flex-col gap-2" role="search" aria-label="Buscar una dirección">
      <label htmlFor={idCampo} className="font-semibold">
        Dirección en la Ciudad de Buenos Aires
      </label>
      <div className="flex flex-col gap-3 sm:flex-row">
        <input
          id={idCampo}
          name="direccion"
          type="text"
          value={valor}
          maxLength={MAXIMO_DIRECCION}
          autoComplete="off"
          enterKeyHint="search"
          placeholder="Av. Corrientes 1234"
          aria-invalid={error !== null}
          aria-describedby={error ? idError : undefined}
          disabled={deshabilitado}
          onChange={(e) => {
            setValor(e.target.value);
            if (error) setError(null);
          }}
          className="min-h-11 w-full flex-1 rounded-control border border-borde-ui bg-superficie px-3 py-2 text-base text-tinta placeholder:text-atenuado"
        />
        <Boton type="submit" disabled={deshabilitado}>
          Ver informe
        </Boton>
      </div>
      <p id={idError} role="alert" className="min-h-6 text-sm font-medium text-tinta">
        {error}
      </p>
    </form>
  );
}
