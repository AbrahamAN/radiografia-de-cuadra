import { useState } from 'react';
import { aplicarPreferencia, leerPreferencia, SIGUIENTE, type Preferencia } from '../lib/tema';
import { Boton } from './Boton';
import { IconoDeTema } from './Iconos';

const ROTULO: Record<Preferencia, string> = { sistema: 'Automático', claro: 'Claro', oscuro: 'Oscuro' };

/** Alterna entre el tema del sistema, claro y oscuro. La elección se guarda (si el navegador deja). */
export function SelectorDeTema({ compacto = false }: { compacto?: boolean }) {
  const [preferencia, setPreferencia] = useState<Preferencia>(leerPreferencia);
  return (
    <Boton
      variante="secundario"
      className={compacto ? 'h-11 w-11 shrink-0 !rounded-full !p-0' : ''}
      aria-label={`Tema: ${ROTULO[preferencia]}. Tocá para cambiarlo.`}
      onClick={() => {
        const siguiente = SIGUIENTE[preferencia];
        aplicarPreferencia(siguiente);
        setPreferencia(siguiente);
      }}
    >
      {compacto ? <IconoDeTema preferencia={preferencia} /> : `Tema: ${ROTULO[preferencia]}`}
    </Boton>
  );
}
