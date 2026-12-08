import { CODIGOS_ADVERTENCIA, CODIGOS_ERROR } from '../errores';
import { CATEGORIAS_RUIDO, TIPOS_DELITO } from '../tipos';
import { RADIOS_PERMITIDOS_M } from './radios';

export interface OpcionesValidacion {
  /** Ignora las claves que el contrato no conoce. El servidor valida estricto; el cliente, tolerante. */
  tolerante?: boolean;
}

/** Subconjunto de JSON Schema / OpenAPI 3 que usamos para describir y probar el contrato. */
export interface Esquema {
  type?: 'string' | 'number' | 'integer' | 'boolean' | 'object' | 'array';
  nullable?: boolean;
  enum?: readonly (string | number)[];
  format?: string;
  description?: string;
  properties?: Record<string, Esquema>;
  required?: readonly string[];
  items?: Esquema;
  /** Para mapas (por ejemplo conteo por tipo): el esquema de los valores. */
  additionalProperties?: Esquema;
  maxLength?: number;
  example?: unknown;
}

const texto = (descripcion?: string): Esquema => ({ type: 'string', ...(descripcion ? { description: descripcion } : {}) });
const entero = (descripcion?: string): Esquema => ({ type: 'integer', ...(descripcion ? { description: descripcion } : {}) });
const numero = (descripcion?: string): Esquema => ({ type: 'number', ...(descripcion ? { description: descripcion } : {}) });
const objeto = (properties: Record<string, Esquema>, descripcion?: string): Esquema => ({
  type: 'object',
  properties,
  required: Object.keys(properties),
  ...(descripcion ? { description: descripcion } : {}),
});
const lista = (items: Esquema): Esquema => ({ type: 'array', items });

export const ESQUEMA_ERROR: Esquema = objeto(
  {
    codigo: { type: 'string', enum: CODIGOS_ERROR, description: 'Código estable y legible por máquinas.' },
    mensaje: texto('Explicación para mostrarle a la persona.'),
  },
  'Toda respuesta de error tiene esta forma.',
);

const ESQUEMA_FUENTE = objeto({
  nombre: texto(),
  url: texto(),
  licencia: texto(),
  fechaDato: texto('Fecha del dato más reciente que se usa (AAAA-MM-DD).'),
});

const ESQUEMA_ADVERTENCIAS: Esquema = lista({ type: 'string', enum: CODIGOS_ADVERTENCIA });

const ESQUEMA_COMPARACION: Esquema = {
  ...objeto(
    {
      percentilMenor: numero('% de puntos de la grilla con menos que esta zona (0 a 100, un decimal).'),
      percentilIgual: numero('% de puntos de la grilla con lo mismo (0 a 100, un decimal).'),
      medianaCiudad: numero(),
      puntosGrilla: entero('Cantidad de puntos de la grilla con el círculo completo dentro de la Ciudad.'),
      banda: { type: 'string', enum: ['bajo', 'medio', 'alto'], nullable: true, description: 'Null si el conteo es 0.' },
    },
    'Comparación con el resto de la Ciudad con el mismo radio.',
  ),
  nullable: true,
};

const ESQUEMA_PUNTO = objeto({ lat: numero(), lon: numero() });

export const ESQUEMA_INFORME: Esquema = objeto(
  {
    direccion: texto('Dirección normalizada por USIG.'),
    centro: ESQUEMA_PUNTO,
    radioMetros: { type: 'integer', enum: RADIOS_PERMITIDOS_M },
    ventana: objeto({ desde: texto(), hasta: texto() }),
    generadoEn: { type: 'string', format: 'date-time' },
    indicadores: objeto({
      delitos: objeto({
        conteo: objeto({
          total: entero(),
          porTipo: { type: 'object', additionalProperties: entero(), description: `Por tipo: ${TIPOS_DELITO.join(', ')}.` },
        }),
        universo: objeto({ filas: entero(), descartadas: entero(), validas: entero() }),
        comparacion: ESQUEMA_COMPARACION,
        texto: lista(texto()),
        advertencias: ESQUEMA_ADVERTENCIAS,
        fuente: ESQUEMA_FUENTE,
      }),
      ruido: objeto({
        conteo: objeto({
          total: entero(),
          porCategoria: { type: 'object', additionalProperties: entero(), description: `Por categoría: ${CATEGORIAS_RUIDO.join(', ')}.` },
        }),
        universo: objeto({ filas: entero(), sinUbicacion: entero() }),
        comparacion: ESQUEMA_COMPARACION,
        texto: lista(texto()),
        advertencias: ESQUEMA_ADVERTENCIAS,
        fuente: ESQUEMA_FUENTE,
      }),
      inundaciones: objeto({
        resultado: objeto({
          dentroDeSector: { type: 'boolean' },
          clasif: { type: 'string', enum: ['Sector Crítico', 'Sector a monitorear'], nullable: true },
          distanciaASectorMetros: { type: 'number', nullable: true },
        }),
        texto: lista(texto()),
        advertencias: ESQUEMA_ADVERTENCIAS,
        fuente: ESQUEMA_FUENTE,
      }),
      subte: objeto({
        estaciones: lista(objeto({ nombre: texto(), linea: texto(), distanciaMetros: numero(), punto: ESQUEMA_PUNTO })),
        texto: lista(texto()),
        advertencias: ESQUEMA_ADVERTENCIAS,
        fuente: ESQUEMA_FUENTE,
      }),
    }),
    advertencias: ESQUEMA_ADVERTENCIAS,
    atribucion: texto('Atribución obligatoria de las fuentes (CC-BY).'),
  },
  'Informe de una dirección.',
);

export const ESQUEMA_FUENTES: Esquema = objeto({
  fuentes: lista(
    objeto({
      clave: texto(),
      nombre: texto(),
      url: texto(),
      licencia: texto(),
      fechaDato: texto(),
      ultimaCarga: {
        ...objeto({ filas: { ...entero(), nullable: true }, descartadas: { ...entero(), nullable: true }, cargadoEn: { type: 'string', format: 'date-time' } }),
        nullable: true,
      },
    }),
  ),
  atribucion: texto(),
});

export const ESQUEMA_SALUD: Esquema = objeto({
  estado: { type: 'string', enum: ['ok', 'caido'] },
  base: { type: 'string', enum: ['ok', 'caida'] },
});

/**
 * Validador mínimo del subconjunto de esquema de arriba. Sirve para comprobar en los tests que lo que
 * la API devuelve cumple lo que OpenAPI promete (tipos, claves obligatorias, enums y sin claves de más).
 */
export function validarContraEsquema(valor: unknown, esquema: Esquema, ruta = '$', opciones: OpcionesValidacion = {}): string[] {
  if (valor === null) return esquema.nullable ? [] : [`${ruta}: es null y no se permite`];
  const problemas: string[] = [];
  switch (esquema.type) {
    case 'string':
      if (typeof valor !== 'string') return [`${ruta}: se esperaba string`];
      break;
    case 'number':
      if (typeof valor !== 'number' || !Number.isFinite(valor)) return [`${ruta}: se esperaba number`];
      break;
    case 'integer':
      if (!Number.isInteger(valor)) return [`${ruta}: se esperaba integer`];
      break;
    case 'boolean':
      if (typeof valor !== 'boolean') return [`${ruta}: se esperaba boolean`];
      break;
    case 'array':
      if (!Array.isArray(valor)) return [`${ruta}: se esperaba array`];
      valor.forEach((v, i) => problemas.push(...validarContraEsquema(v, esquema.items!, `${ruta}[${i}]`, opciones)));
      break;
    case 'object': {
      if (typeof valor !== 'object' || Array.isArray(valor)) return [`${ruta}: se esperaba object`];
      const obj = valor as Record<string, unknown>;
      if (esquema.properties) {
        // Object.hasOwn y no `in` ni `[clave]`: un JSON con la clave "__proto__" no puede hacerse pasar por una propiedad conocida.
        for (const clave of esquema.required ?? []) if (!Object.hasOwn(obj, clave)) problemas.push(`${ruta}.${clave}: falta`);
        for (const [clave, v] of Object.entries(obj)) {
          const hijo = Object.hasOwn(esquema.properties, clave) ? esquema.properties[clave] : undefined;
          // Modo tolerante (el cliente): una clave que la API agregue después no rompe la web.
          if (!hijo) {
            if (!opciones.tolerante) problemas.push(`${ruta}.${clave}: no figura en el contrato`);
          } else problemas.push(...validarContraEsquema(v, hijo, `${ruta}.${clave}`, opciones));
        }
      } else if (esquema.additionalProperties) {
        for (const [clave, v] of Object.entries(obj)) {
          problemas.push(...validarContraEsquema(v, esquema.additionalProperties, `${ruta}.${clave}`, opciones));
        }
      }
      break;
    }
  }
  if (esquema.enum && !esquema.enum.includes(valor as string | number)) problemas.push(`${ruta}: ${String(valor)} no está en el enum`);
  return problemas;
}
