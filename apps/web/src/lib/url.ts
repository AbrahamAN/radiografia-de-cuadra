import { RADIO_POR_DEFECTO_M, RADIOS_PERMITIDOS_M } from '@radiografia/dominio/contrato';

export const MAXIMO_DIRECCION_URL = 200;

/** Un radio de la URL que no sea uno de los permitidos (abc, 275) cae en el de por defecto. */
export function radioDeUrl(valor: string | null): { radio: number; valido: boolean } {
  if (valor === null) return { radio: RADIO_POR_DEFECTO_M, valido: true };
  const n = /^\d{1,5}$/.test(valor) ? Number(valor) : NaN;
  return RADIOS_PERMITIDOS_M.includes(n) ? { radio: n, valido: true } : { radio: RADIO_POR_DEFECTO_M, valido: false };
}
