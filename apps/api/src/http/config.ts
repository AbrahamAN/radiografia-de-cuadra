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
  const crudo = env['TRUST_PROXY']?.trim();
  if (crudo !== undefined && crudo !== '' && crudo !== '0' && !/^[1-9]\d?$/.test(crudo)) {
    // "true" o un texto cualquiera se ignoraba en silencio y dejaba el límite de uso mal calculado.
    throw new Error(`TRUST_PROXY tiene que ser la cantidad de proxies delante (un entero, por ejemplo 1), no "${crudo}".`);
  }
  const saltos = Number(crudo);
  return {
    ...CONFIGURACION_POR_DEFECTO,
    puerto: Number(env['PORT']) || CONFIGURACION_POR_DEFECTO.puerto,
    origenesPermitidos: (env['CORS_ORIGINS'] ?? '')
      .split(',')
      .map((o) => o.trim())
      .filter((o) => o !== '' && o !== '*'),
    confiarEnProxy: saltos > 0 ? saltos : false,
  };
}
