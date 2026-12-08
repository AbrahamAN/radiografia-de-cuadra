import { RADIOS_PERMITIDOS_M } from '@radiografia/dominio/contrato';
import { useId } from 'react';

export interface SelectorRadioProps {
  valor: number;
  onCambiar: (radio: number) => void;
}

/** Solo ofrece los radios válidos: la web no puede pedir uno que la API rechace. */
export function SelectorRadio({ valor, onCambiar }: SelectorRadioProps) {
  const nombre = useId();
  return (
    <fieldset className="m-0 border-0 p-0">
      <legend className="mb-2 font-semibold">Radio alrededor de la dirección</legend>
      <div className="flex flex-wrap gap-2">
        {RADIOS_PERMITIDOS_M.map((radio) => (
          <label
            key={radio}
            className="relative inline-flex min-h-11 min-w-16 cursor-pointer items-center justify-center rounded-control border border-borde-ui bg-superficie px-3 text-base has-[:checked]:border-acento has-[:checked]:bg-acento has-[:checked]:text-sobre-acento has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-acento"
          >
            <input
              type="radio"
              name={nombre}
              value={radio}
              checked={valor === radio}
              onChange={() => onCambiar(radio)}
              className="absolute inset-0 m-0 cursor-pointer opacity-0"
            />
            <span aria-hidden="false">{radio} m</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
