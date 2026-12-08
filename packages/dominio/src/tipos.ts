export interface Punto {
  lat: number;
  lon: number;
}

/** Coordenada [lon, lat]. */
export type Coordenada = readonly [number, number];
export type Anillo = readonly Coordenada[];
/** El primer anillo es el exterior; los siguientes son huecos. */
export type Poligono = readonly Anillo[];

export const TIPOS_DELITO = ['Homicidios', 'Robo', 'Hurto', 'Lesiones', 'Amenazas', 'Vialidad'] as const;
export type TipoDelito = (typeof TIPOS_DELITO)[number];
export const TIPOS_DELITO_POR_DEFECTO: readonly TipoDelito[] = ['Homicidios', 'Robo', 'Hurto', 'Lesiones'];

export interface Delito {
  tipo: TipoDelito;
  /** null cuando el archivo trae NULL. */
  lat: number | null;
  lon: number | null;
}

export const CATEGORIAS_RUIDO = [
  'fuentes_fijas_comerciales',
  'fuentes_fijas_no_comerciales_y_moviles',
  'vibraciones',
  'ruido_general_historico',
] as const;
export type CategoriaRuido = (typeof CATEGORIAS_RUIDO)[number];

export interface Reclamo {
  prestacion: string;
  /** AAAA-MM-DD */
  fechaIngreso: string;
  punto: Punto | null;
}

export type ClasificacionAnegamiento = 'Sector Crítico' | 'Sector a monitorear';

export interface SectorAnegamiento {
  clasif: ClasificacionAnegamiento;
  /** MultiPolygon: lista de polígonos. */
  poligonos: readonly Poligono[];
}

export interface Estacion {
  nombre: string;
  linea: string;
  punto: Punto;
}

export interface VentanaTemporal {
  /** AAAA-MM-DD, inclusive */
  desde: string;
  hasta: string;
}

export const VENTANA_2025: VentanaTemporal = { desde: '2025-01-01', hasta: '2025-12-31' };
