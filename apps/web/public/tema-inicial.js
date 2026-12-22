// Aplica el tema guardado antes de pintar, para que no parpadee. localStorage puede no estar disponible.
// Es un archivo y no un script dentro de index.html para que la política de seguridad de contenido no necesite 'unsafe-inline'.
try {
  var t = localStorage.getItem('tema');
  if (t === 'claro' || t === 'oscuro') document.documentElement.dataset.tema = t;
} catch (e) {}
