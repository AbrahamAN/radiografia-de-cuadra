import { ErrorDominio, RADIO_POR_DEFECTO_M } from '@radiografia/dominio';

/** `direccion` llega de la URL: puede faltar, repetirse (array) o ser un objeto. Solo se acepta un texto razonable. */
export function leerDireccion(valor: unknown, maximo: number): string {
  if (typeof valor !== 'string') {
    throw new ErrorDominio('PARAMETRO_INVALIDO', 'Falta el parámetro "direccion" (un solo texto).');
  }
  const direccion = valor.trim().replace(/\s+/g, ' ');
  if (direccion === '') throw new ErrorDominio('PARAMETRO_INVALIDO', 'El parámetro "direccion" está vacío.');
  if (direccion.length > maximo) {
    throw new ErrorDominio('PARAMETRO_INVALIDO', `El parámetro "direccion" no puede pasar de ${maximo} caracteres.`);
  }
  return direccion;
}

/** `radio` es opcional; si viene, tiene que ser un entero. Que sea uno de los permitidos lo valida el dominio. */
export function leerRadio(valor: unknown): number {
  if (valor === undefined) return RADIO_POR_DEFECTO_M;
  if (typeof valor !== 'string' || !/^\d{1,5}$/.test(valor)) {
    throw new ErrorDominio('RADIO_INVALIDO', 'El parámetro "radio" tiene que ser un número entero de metros.');
  }
  return Number(valor);
}
