export interface Configuracion {
  puerto: number;
  /** Orígenes permitidos por CORS. Vacío: se deniega todo (nunca "*"). */
  origenesPermitidos: string[];
  /** Cuántos proxies hay delante (para leer bien la IP de quien consulta). false: ninguno. */
  confiarEnProxy: number | false;
  /** Pedidos por ventana y por IP. */
  limiteDeUso: { pedidos: number; ventanaMs: number };
  /** Máximo de caracteres de `direccion`. */
  maximoDireccion: number;
}

export const CONFIGURACION_POR_DEFECTO: Configuracion = {
  puerto: 3000,
  origenesPermitidos: [],
  confiarEnProxy: false,
  limiteDeUso: { pedidos: 20, ventanaMs: 60_000 },
  maximoDireccion: 200,
};

/** Lee la configuración de variables de entorno: `PORT`, `CORS_ORIGINS` (separados por coma) y `TRUST_PROXY` (saltos). */
export function configuracionDesdeEntorno(env: Record<string, string | undefined>): Configuracion {
  const saltos = Number(env['TRUST_PROXY']);
  return {
    ...CONFIGURACION_POR_DEFECTO,
    puerto: Number(env['PORT']) || CONFIGURACION_POR_DEFECTO.puerto,
    origenesPermitidos: (env['CORS_ORIGINS'] ?? '')
      .split(',')
      .map((o) => o.trim())
      .filter((o) => o !== '' && o !== '*'),
    confiarEnProxy: Number.isInteger(saltos) && saltos > 0 ? saltos : false,
  };
}
