export type Preferencia = 'sistema' | 'claro' | 'oscuro';

/** localStorage puede no estar disponible (ventana privada, datos bloqueados): todo va con try/catch. */
export function leerPreferencia(): Preferencia {
  try {
    const t = localStorage.getItem('tema');
    return t === 'claro' || t === 'oscuro' ? t : 'sistema';
  } catch {
    return 'sistema';
  }
}

export function aplicarPreferencia(p: Preferencia): void {
  const raiz = document.documentElement;
  if (p === 'sistema') delete raiz.dataset['tema'];
  else raiz.dataset['tema'] = p;
  try {
    if (p === 'sistema') localStorage.removeItem('tema');
    else localStorage.setItem('tema', p);
  } catch {
    /* sin almacenamiento: el cambio vale solo para esta visita */
  }
}

/** Tema efectivo ahora: el elegido, o el del sistema si no se eligió. */
export function temaEfectivo(): 'claro' | 'oscuro' {
  const elegido = document.documentElement.dataset['tema'];
  if (elegido === 'claro' || elegido === 'oscuro') return elegido;
  return typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches ? 'oscuro' : 'claro';
}

export const SIGUIENTE: Record<Preferencia, Preferencia> = { sistema: 'claro', claro: 'oscuro', oscuro: 'sistema' };
