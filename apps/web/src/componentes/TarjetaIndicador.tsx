import type { CodigoAdvertencia, Fuente } from '@radiografia/dominio/contrato';
import { useId, type ReactNode } from 'react';
import { ListaDeAdvertencias } from './Advertencia';
import { FuenteDelDato } from './FuenteDelDato';

export interface TarjetaIndicadorProps {
  titulo: string;
  /** La cifra principal (NumeroPrincipal) o un resumen equivalente. */
  destacado?: ReactNode;
  /** Las frases que arma el dominio, tal cual: la web no escribe afirmaciones propias sobre los datos. */
  textos: readonly string[];
  advertencias: readonly CodigoAdvertencia[];
  fuente: Fuente;
  /** Visualización o detalle debajo de las frases. */
  children?: ReactNode;
}

export function TarjetaIndicador({ titulo, destacado, textos, advertencias, fuente, children }: TarjetaIndicadorProps) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="flex flex-col gap-4 rounded-tarjeta border border-borde bg-superficie p-5 shadow-tarjeta">
      <h2 id={id} className="m-0 text-lg font-semibold text-tinta">
        {titulo}
      </h2>
      {destacado}
      <div className="flex flex-col gap-2">
        {textos.map((t) => (
          <p key={t} className="m-0 text-base text-tinta">
            {t}
          </p>
        ))}
      </div>
      {children}
      <ListaDeAdvertencias codigos={advertencias} />
      <FuenteDelDato fuente={fuente} />
    </section>
  );
}
