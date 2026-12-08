import { useEffect, useState } from 'react';
import { temaEfectivo } from './tema';

/** Tema efectivo (claro u oscuro) que se actualiza si la persona lo cambia o cambia el del sistema. */
export function useTemaEfectivo(): 'claro' | 'oscuro' {
  const [tema, setTema] = useState(temaEfectivo);
  useEffect(() => {
    const actualizar = (): void => setTema(temaEfectivo());
    const observador = new MutationObserver(actualizar);
    observador.observe(document.documentElement, { attributes: true, attributeFilter: ['data-tema'] });
    const medio = typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: dark)') : null;
    medio?.addEventListener('change', actualizar);
    return () => {
      observador.disconnect();
      medio?.removeEventListener('change', actualizar);
    };
  }, []);
  return tema;
}
