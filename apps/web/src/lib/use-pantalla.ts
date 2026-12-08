import { useEffect } from 'react';

export const NOMBRE_DEL_SITIO = 'Radiografía de la cuadra';

// La primera pantalla de la visita no roba el foco (el primer Tab tiene que ser "Saltar al contenido");
// las que se abren después, al navegar dentro de la web, sí.
let esLaPrimeraPantalla = true;

/**
 * Pone el título de la pestaña (WCAG 2.4.2) y, al navegar entre pantallas, lleva el foco al contenido nuevo:
 * sin esto el foco queda en un elemento que ya no existe y quien usa teclado o lector de pantalla no se entera
 * de que cambió la pantalla.
 */
export function usePantalla(titulo: string): void {
  useEffect(() => {
    document.title = titulo === NOMBRE_DEL_SITIO ? titulo : `${titulo} · ${NOMBRE_DEL_SITIO}`;
  }, [titulo]);

  useEffect(() => {
    if (esLaPrimeraPantalla) {
      esLaPrimeraPantalla = false;
      return;
    }
    const principal = document.getElementById('contenido');
    principal?.focus({ preventScroll: true });
    window.scrollTo?.({ top: 0 });
  }, []);
}

/** Solo para tests: vuelve al estado de "recién abierta la web". */
export function reiniciarPrimeraPantalla(): void {
  esLaPrimeraPantalla = true;
}
