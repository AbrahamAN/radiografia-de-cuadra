export type CodigoError =
  | 'DIRECCION_NO_ENCONTRADA'
  | 'DIRECCION_FUERA_DE_CABA'
  | 'RADIO_INVALIDO'
  | 'PARAMETRO_INVALIDO'
  | 'LIMITE_DE_USO_EXCEDIDO'
  | 'RUTA_NO_ENCONTRADA'
  | 'GEOCODIFICADOR_NO_DISPONIBLE'
  | 'ERROR_INTERNO';

/** Catálogo completo de códigos de error (la API lo expone y lo prueba contra OpenAPI). */
export const CODIGOS_ERROR: readonly CodigoError[] = [
  'PARAMETRO_INVALIDO',
  'RADIO_INVALIDO',
  'DIRECCION_NO_ENCONTRADA',
  'DIRECCION_FUERA_DE_CABA',
  'LIMITE_DE_USO_EXCEDIDO',
  'RUTA_NO_ENCONTRADA',
  'ERROR_INTERNO',
  'GEOCODIFICADOR_NO_DISPONIBLE',
];

export class ErrorDominio extends Error {
  constructor(
    readonly codigo: CodigoError,
    mensaje: string,
  ) {
    super(mensaje);
    this.name = 'ErrorDominio';
  }

  toJSON(): { codigo: CodigoError; mensaje: string } {
    return { codigo: this.codigo, mensaje: this.message };
  }
}

export type CodigoAdvertencia =
  | 'UBICACION_APROXIMADA'
  | 'DATO_2019'
  | 'DATOS_2025_EN_REVISION'
  | 'SIN_COMPARACION_ANUAL'
  | 'RADIO_CORTADO_POR_LIMITE';

export const CODIGOS_ADVERTENCIA: readonly CodigoAdvertencia[] = [
  'UBICACION_APROXIMADA',
  'DATO_2019',
  'DATOS_2025_EN_REVISION',
  'SIN_COMPARACION_ANUAL',
  'RADIO_CORTADO_POR_LIMITE',
];
