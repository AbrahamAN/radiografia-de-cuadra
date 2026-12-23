import type { CodigoErrorWeb } from './cliente';

export type AccionDeError = 'reintentar' | 'ejemplos' | 'esperar' | 'volver';

export interface MensajeDeError {
  titulo: string;
  explicacion: string;
  accion: AccionDeError;
}

/**
 * Cada error tiene un título, una explicación y una acción. Los códigos no se muestran nunca,
 * y no hay texto técnico: el mensaje del servidor solo se usa para direcciones que no existen.
 */
export const MENSAJES_DE_ERROR: Record<CodigoErrorWeb, MensajeDeError> = {
  DIRECCION_NO_ENCONTRADA: {
    titulo: 'No encontramos esa dirección',
    explicacion: 'Probá con el nombre de la calle y la altura, por ejemplo "Av. Corrientes 1234".',
    accion: 'ejemplos',
  },
  DIRECCION_FUERA_DE_CABA: {
    titulo: 'Esa dirección no está en la Ciudad de Buenos Aires',
    explicacion: 'Por ahora el informe cubre solo la Ciudad Autónoma de Buenos Aires.',
    accion: 'ejemplos',
  },
  PARAMETRO_INVALIDO: {
    titulo: 'Revisá la dirección',
    explicacion: 'Escribí una dirección de hasta 200 caracteres.',
    accion: 'volver',
  },
  RADIO_INVALIDO: {
    titulo: 'Ese radio no es válido',
    explicacion: 'Elegí uno de los radios del selector: de 150 a 500 metros.',
    accion: 'volver',
  },
  LIMITE_DE_USO_EXCEDIDO: {
    titulo: 'Hiciste demasiados pedidos',
    explicacion: 'Para no saturar el servicio hay un límite por minuto. Esperá unos segundos y probá de nuevo.',
    accion: 'esperar',
  },
  GEOCODIFICADOR_NO_DISPONIBLE: {
    titulo: 'El servicio de direcciones no responde',
    explicacion:
      'El servicio de la Ciudad que ubica las direcciones no está disponible en este momento. Mientras tanto, tocá el mapa: elegir un lugar ahí no lo necesita.',
    accion: 'reintentar',
  },
  RUTA_NO_ENCONTRADA: {
    titulo: 'No pudimos conectar con el servidor',
    explicacion: 'Algo falló de nuestro lado. Probá de nuevo en un rato.',
    accion: 'reintentar',
  },
  ERROR_INTERNO: {
    titulo: 'No pudimos conectar con el servidor',
    explicacion: 'Algo falló de nuestro lado. Probá de nuevo en un rato.',
    accion: 'reintentar',
  },
  SIN_CONEXION: {
    titulo: 'No pudimos conectar con el servidor',
    explicacion: 'Revisá tu conexión y probá de nuevo.',
    accion: 'reintentar',
  },
  TIEMPO_AGOTADO: {
    titulo: 'El servidor tardó demasiado',
    explicacion: 'Puede estar despertando. Probá de nuevo en unos segundos.',
    accion: 'reintentar',
  },
  RESPUESTA_INVALIDA: {
    titulo: 'No pudimos leer la respuesta del servidor',
    explicacion: 'Recibimos algo que no esperábamos. Probá de nuevo en un rato.',
    accion: 'reintentar',
  },
};
