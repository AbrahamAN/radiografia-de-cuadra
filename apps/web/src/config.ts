/**
 * Dirección de la API. Vacía: mismo origen (en desarrollo y en `vite preview`, el proxy de Vite reenvía /v1 y /docs).
 * En producción, si la API está en otro host, se define VITE_API_URL al compilar. Se lee en cada llamada, no al cargar
 * el módulo, para poder probarla.
 */
export function urlApi(): string {
  const valor = import.meta.env['VITE_API_URL'] as string | undefined;
  return (valor ?? '').trim().replace(/\/+$/, '');
}
