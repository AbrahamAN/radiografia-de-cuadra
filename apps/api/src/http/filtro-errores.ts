import { ArgumentsHost, Catch, HttpException, Logger, type ExceptionFilter } from '@nestjs/common';
import { ErrorDominio, type CodigoError } from '@radiografia/dominio';
import type { Response } from 'express';

export const ESTADO_POR_CODIGO: Record<CodigoError, number> = {
  PARAMETRO_INVALIDO: 400,
  RADIO_INVALIDO: 400,
  DIRECCION_NO_ENCONTRADA: 404,
  DIRECCION_FUERA_DE_CABA: 422,
  LIMITE_DE_USO_EXCEDIDO: 429,
  RUTA_NO_ENCONTRADA: 404,
  ERROR_INTERNO: 500,
  GEOCODIFICADOR_NO_DISPONIBLE: 503,
};

const MENSAJES_FIJOS: Partial<Record<CodigoError, string>> = {
  LIMITE_DE_USO_EXCEDIDO: 'Hiciste demasiados pedidos. Esperá un minuto y probá de nuevo.',
  RUTA_NO_ENCONTRADA: 'Esa ruta no existe.',
  ERROR_INTERNO: 'Ocurrió un error inesperado. Probá de nuevo más tarde.',
  PARAMETRO_INVALIDO: 'El pedido no es válido.',
};

/**
 * Filtro global: toda respuesta de error tiene la forma `{ codigo, mensaje }`.
 * Lo que no es un ErrorDominio se reduce a un mensaje genérico: nunca se devuelve el texto de una excepción interna.
 */
@Catch()
export class FiltroErrores implements ExceptionFilter {
  private readonly log = new Logger('Errores');

  catch(excepcion: unknown, host: ArgumentsHost): void {
    const respuesta = host.switchToHttp().getResponse<Response>();
    let codigo: CodigoError;
    let mensaje: string;

    if (excepcion instanceof ErrorDominio) {
      codigo = excepcion.codigo;
      mensaje = excepcion.message;
    } else if (excepcion instanceof HttpException) {
      const estado = excepcion.getStatus();
      codigo = estado === 404 ? 'RUTA_NO_ENCONTRADA' : estado >= 500 ? 'ERROR_INTERNO' : 'PARAMETRO_INVALIDO';
      mensaje = MENSAJES_FIJOS[codigo]!;
    } else {
      this.log.error(excepcion instanceof Error ? (excepcion.stack ?? excepcion.message) : String(excepcion));
      codigo = 'ERROR_INTERNO';
      mensaje = MENSAJES_FIJOS[codigo]!;
    }

    respuesta.status(ESTADO_POR_CODIGO[codigo]).json({ codigo, mensaje });
  }
}
