/** Los marcadores del mapa son elementos del DOM: tienen rol y nombre para los lectores de pantalla. */

/** El lugar elegido (un círculo) y la estación de subte (un cuadrado). */
export function marcador(color: string, borde: string, forma: 'circulo' | 'cuadrado', rotulo: string): HTMLElement {
  const el = document.createElement('div');
  // role="img": un aria-label sobre un div sin rol está prohibido (axe: aria-prohibited-attr).
  el.setAttribute('role', 'img');
  el.setAttribute('aria-label', rotulo);
  el.title = rotulo;
  Object.assign(el.style, {
    width: '18px',
    height: '18px',
    background: color,
    border: `3px solid ${borde}`,
    borderRadius: forma === 'circulo' ? '50%' : '4px',
    boxShadow: '0 1px 3px rgb(0 0 0 / 0.4)',
  });
  return el;
}

/** El aro que marca el comercio elegido en la lista. */
export function aroDeEnfoque(color: string, rotulo: string): HTMLElement {
  const el = document.createElement('div');
  el.setAttribute('role', 'img');
  el.setAttribute('aria-label', rotulo);
  Object.assign(el.style, {
    width: '44px',
    height: '44px',
    borderRadius: '50%',
    border: `4px solid ${color}`,
    boxShadow: '0 0 0 2px rgb(255 255 255 / 0.9), 0 2px 8px rgb(0 0 0 / 0.35)',
    pointerEvents: 'none',
  });
  return el;
}
