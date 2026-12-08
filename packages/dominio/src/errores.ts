export type CodigoError =
  | 'DIRECCION_NO_ENCONTRADA'
  | 'DIRECCION_FUERA_DE_CABA'
  | 'RADIO_INVALIDO'
  | 'GEOCODIFICADOR_NO_DISPONIBLE';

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
