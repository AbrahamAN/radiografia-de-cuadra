// Subpath liviano para la web: solo constantes, el esquema del informe y tipos. No importa proj4 ni nada de servidor.
export * from './radios';
export * from './esquema';
export { CODIGOS_ERROR, CODIGOS_ADVERTENCIA } from '../errores';
export type { CodigoError, CodigoAdvertencia } from '../errores';
export type {
  Informe,
  Fuente,
  IndicadorDelitos,
  IndicadorRuido,
  IndicadorInundaciones,
  IndicadorSubte,
} from '../informe';
export type { Comparacion, Banda } from '../percentil';
export type { EstacionCercana } from '../subte';
export type { ResultadoInundaciones } from '../inundaciones';
export type { ConteoDelitos } from '../delitos';
export type { ConteoRuido } from '../ruido';
export type { Punto, VentanaTemporal, TipoDelito, CategoriaRuido, ClasificacionAnegamiento } from '../tipos';
