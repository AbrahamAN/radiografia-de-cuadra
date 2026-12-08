import { useState } from 'react';
import { aplicarPreferencia, leerPreferencia, SIGUIENTE, type Preferencia } from '../lib/tema';
import { Boton } from './Boton';

const ROTULO: Record<Preferencia, string> = { sistema: 'Automático', claro: 'Claro', oscuro: 'Oscuro' };

/** Alterna entre el tema del sistema, claro y oscuro. La elección se guarda (si el navegador deja). */
export function SelectorDeTema() {
  const [preferencia, setPreferencia] = useState<Preferencia>(leerPreferencia);
  return (
    <Boton
      variante="secundario"
      aria-label={`Tema: ${ROTULO[preferencia]}. Tocá para cambiarlo.`}
      onClick={() => {
        const siguiente = SIGUIENTE[preferencia];
        aplicarPreferencia(siguiente);
        setPreferencia(siguiente);
      }}
    >
      Tema: {ROTULO[preferencia]}
    </Boton>
  );
}
