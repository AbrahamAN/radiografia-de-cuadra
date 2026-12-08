import { join } from 'node:path';
import type { DbTransaccional } from '../persistencia/db';
import { ARCHIVOS, infoArchivo } from './archivos';
import { cargarEnBase, type MetaFuente, type ResumenCarga } from './base';
import { verificarExpectativas, type Lecturas } from './expectativas';
import { leerComunas, leerDelitos, leerEstaciones, leerReclamosDeRuido, leerSectoresAnegamiento } from './lectores';
import { unirComunas } from './limite';

export interface OpcionesCarga {
  /** Si es false, no se comparan los totales con lo verificado (solo para datos de prueba). */
  verificar?: boolean;
  registrar?: (mensaje: string) => void;
}

/** Lee los archivos de `carpeta`, los carga en la base y devuelve el resumen. Aborta si la fuente cambió. */
export async function cargarDesdeArchivos(
  db: DbTransaccional,
  carpeta: string,
  { verificar = true, registrar = () => undefined }: OpcionesCarga = {},
): Promise<ResumenCarga> {
  const ruta = (nombre: string): string => join(carpeta, nombre);
  const archivo = (fuente: string) => {
    const a = ARCHIVOS.find((x) => x.fuente === fuente);
    if (!a) throw new Error(`Fuente desconocida: ${fuente}`);
    return a.nombre;
  };

  registrar('Leyendo límite de la Ciudad…');
  const comunas = await leerComunas(ruta(archivo('limite')));
  const { limite, anillosInterioresDescartados } = await unirComunas(db, comunas);
  registrar(`Límite: ${comunas.length} comunas unidas; ${anillosInterioresDescartados} anillos interiores descartados.`);

  registrar('Leyendo delitos…');
  const delitos = await leerDelitos(ruta(archivo('delitos')));
  registrar('Leyendo reclamos de SUACI (es el archivo más grande)…');
  const { reclamos, filasLeidas } = await leerReclamosDeRuido(ruta(archivo('ruido')));
  const sectores = await leerSectoresAnegamiento(ruta(archivo('inundaciones')));
  const estaciones = await leerEstaciones(ruta(archivo('subte')));

  const lecturas: Lecturas = {
    delitosLeidos: delitos.length,
    reclamosLeidos: filasLeidas,
    comunas: comunas.length,
    sectores: {
      total: sectores.length,
      criticos: sectores.filter((s) => s.clasif === 'Sector Crítico').length,
      aMonitorear: sectores.filter((s) => s.clasif === 'Sector a monitorear').length,
    },
    estaciones: estaciones.length,
  };

  const metas: MetaFuente[] = [];
  for (const a of ARCHIVOS) {
    const info = await infoArchivo(ruta(a.nombre));
    metas.push({ fuente: a.fuente, bytes: info.bytes, sha256: info.sha256 });
  }

  registrar('Cargando en la base…');
  const resumen = await cargarEnBase(
    db,
    { limite, delitos, reclamos, sectores, estaciones, metas },
    verificar ? (r) => verificarExpectativas(lecturas, r) : undefined,
  );

  // Totales por fuente para /v1/fuentes (después de confirmar la carga).
  const filas: Record<string, [number, number]> = {
    delitos: [lecturas.delitosLeidos, lecturas.delitosLeidos - resumen.delitos.guardadas],
    ruido: [lecturas.reclamosLeidos, lecturas.reclamosLeidos - resumen.ruido.guardadas],
    inundaciones: [sectores.length, 0],
    subte: [estaciones.length, 0],
    limite: [comunas.length, 0],
  };
  for (const [fuente, [f, d]] of Object.entries(filas)) {
    await db.query('UPDATE carga_meta SET filas = $2::int, descartadas = $3::int WHERE fuente = $1', [fuente, f, d]);
  }
  return resumen;
}
