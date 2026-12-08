import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { mkdir, rename, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const CDN = 'https://cdn.buenosaires.gob.ar/datosabiertos/datasets';

export interface ArchivoFuente {
  /** Nombre local dentro de la carpeta de datos. */
  nombre: string;
  /** Clave de `carga_meta` y de /v1/fuentes. */
  fuente: 'delitos' | 'ruido' | 'inundaciones' | 'subte' | 'limite';
  url: string;
}

export const ARCHIVOS: readonly ArchivoFuente[] = [
  { nombre: 'delitos_2025.csv', fuente: 'delitos', url: `${CDN}/ministerio-de-justicia-y-seguridad/delitos/delitos_2025.csv` },
  {
    nombre: 'sistema-unico-de-atencion-ciudadana-2025.csv',
    fuente: 'ruido',
    url: `${CDN}/atencion-ciudadana/sistema-unico-atencion-ciudadana/sistema-unico-de-atencion-ciudadana-2025.csv`,
  },
  {
    nombre: 'sitios-pasibles-de-anegamiento-por-precipitacion-2019.csv',
    fuente: 'inundaciones',
    url: `${CDN}/ministerio-de-justicia-y-seguridad/sitios-posibles-anegamiento/sitios-pasibles-de-anegamiento-por-precipitacion-2019.csv`,
  },
  { nombre: 'estaciones_de_subte.geojson', fuente: 'subte', url: `${CDN}/sbase/subte-estaciones/estaciones_de_subte.geojson` },
  { nombre: 'comunas.geojson', fuente: 'limite', url: `${CDN}/innovacion-transformacion-digital/comunas/comunas.geojson` },
];

export async function sha256(ruta: string): Promise<string> {
  const hash = createHash('sha256');
  for await (const trozo of createReadStream(ruta)) hash.update(trozo as Buffer);
  return hash.digest('hex');
}

export async function infoArchivo(ruta: string): Promise<{ bytes: number; sha256: string }> {
  return { bytes: (await stat(ruta)).size, sha256: await sha256(ruta) };
}

const espera = (ms: number): Promise<void> => new Promise((resolver) => setTimeout(resolver, ms));

/**
 * Baja los archivos de a uno (sin paralelo, como pide la guía de BA Data) y reintenta ante 503 u otros fallos.
 * Con `fetch` inyectable para poder probarlo sin red.
 */
export async function descargarArchivos(
  carpeta: string,
  opciones: {
    archivos?: readonly ArchivoFuente[];
    reintentos?: number;
    esperaMs?: number;
    traer?: typeof fetch;
    registrar?: (mensaje: string) => void;
  } = {},
): Promise<void> {
  const { archivos = ARCHIVOS, reintentos = 5, esperaMs = 5_000, traer = fetch, registrar = () => undefined } = opciones;
  await mkdir(carpeta, { recursive: true });
  for (const archivo of archivos) {
    let ultimoError: unknown;
    for (let intento = 1; intento <= reintentos; intento++) {
      try {
        const respuesta = await traer(archivo.url, { redirect: 'follow' });
        if (!respuesta.ok) throw new Error(`HTTP ${respuesta.status}`);
        // Se escribe a un archivo temporal y se renombra: si se corta a mitad, no queda un archivo truncado.
        const destino = join(carpeta, archivo.nombre);
        await writeFile(`${destino}.parte`, Buffer.from(await respuesta.arrayBuffer()));
        await rename(`${destino}.parte`, destino);
        registrar(`${archivo.nombre}: ok`);
        ultimoError = undefined;
        break;
      } catch (error) {
        ultimoError = error;
        registrar(`${archivo.nombre}: intento ${intento}/${reintentos} falló (${(error as Error).message})`);
        if (intento < reintentos) await espera(esperaMs * intento);
      }
    }
    if (ultimoError) throw new Error(`No se pudo bajar ${archivo.url}: ${(ultimoError as Error).message}`);
  }
}
