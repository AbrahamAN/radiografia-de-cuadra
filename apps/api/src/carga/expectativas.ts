import type { ResumenCarga } from './base';
import { ErrorCarga } from './lectores';

/** Lo que se leyó de los archivos, antes de cargar. */
export interface Lecturas {
  delitosLeidos: number;
  reclamosLeidos: number;
  comunas: number;
  sectores: { total: number; criticos: number; aMonitorear: number };
  estaciones: number;
}

/**
 * Totales verificados en docs/fuentes.md y docs/dominio.md (año 2025). Si una fuente se actualiza,
 * la carga aborta en lugar de cargar en silencio datos distintos de los que se verificaron.
 */
export const ESPERADO = {
  delitosLeidos: 133_203,
  delitosPorDefecto: { filas: 111_332, descartadas: 1_675, validas: 109_657 },
  delitosGuardados: 130_421,
  ruido: { filas: 3_915, sinUbicacion: 15, guardadas: 3_900 },
  comunas: 15,
  sectores: { total: 129, criticos: 114, aMonitorear: 15 },
  estaciones: 90,
  // 150, 300 y 500 m se midieron aparte (docs/api.md); el resto es la salida de esta misma carga, fijada como regresión.
  grilla: {
    puntos: 3_268,
    circuloCompleto: { 150: 3_081, 200: 3_023, 250: 2_970, 300: 2_927, 350: 2_872, 400: 2_820, 450: 2_778, 500: 2_733 } as Record<number, number>,
  },
  /** Margen de la grilla: depende de la geometría del límite. */
  margenGrilla: 0.01,
} as const;

export function verificarExpectativas(lecturas: Lecturas, resumen: ResumenCarga): void {
  const problemas: string[] = [];
  const igual = (nombre: string, real: number, esperado: number): void => {
    if (real !== esperado) problemas.push(`${nombre}: se esperaba ${esperado} y hay ${real}`);
  };
  const cerca = (nombre: string, real: number, esperado: number): void => {
    if (Math.abs(real - esperado) > esperado * ESPERADO.margenGrilla) {
      problemas.push(`${nombre}: se esperaba ${esperado} (±${ESPERADO.margenGrilla * 100}%) y hay ${real}`);
    }
  };

  igual('delitos leídos', lecturas.delitosLeidos, ESPERADO.delitosLeidos);
  igual('delitos (4 tipos) filas', resumen.delitos.filas, ESPERADO.delitosPorDefecto.filas);
  igual('delitos (4 tipos) descartadas', resumen.delitos.descartadas, ESPERADO.delitosPorDefecto.descartadas);
  igual('delitos (4 tipos) válidas', resumen.delitos.validas, ESPERADO.delitosPorDefecto.validas);
  igual('delitos guardados (6 tipos)', resumen.delitos.guardadas, ESPERADO.delitosGuardados);
  igual('reclamos de ruido en la ventana', resumen.ruido.filas, ESPERADO.ruido.filas);
  igual('reclamos de ruido sin ubicación', resumen.ruido.sinUbicacion, ESPERADO.ruido.sinUbicacion);
  igual('reclamos de ruido guardados', resumen.ruido.guardadas, ESPERADO.ruido.guardadas);
  igual('comunas', lecturas.comunas, ESPERADO.comunas);
  igual('sectores de anegamiento', lecturas.sectores.total, ESPERADO.sectores.total);
  igual('sectores críticos', lecturas.sectores.criticos, ESPERADO.sectores.criticos);
  igual('sectores a monitorear', lecturas.sectores.aMonitorear, ESPERADO.sectores.aMonitorear);
  igual('estaciones de subte', lecturas.estaciones, ESPERADO.estaciones);
  cerca('puntos de la grilla', resumen.grilla.puntos, ESPERADO.grilla.puntos);
  for (const [radio, esperado] of Object.entries(ESPERADO.grilla.circuloCompleto)) {
    cerca(`grilla con círculo completo a ${radio} m`, resumen.grilla.circuloCompleto[Number(radio)] ?? 0, esperado);
  }

  if (problemas.length > 0) {
    throw new ErrorCarga(
      `La fuente cambió; revisá docs/fuentes.md. No se confirmó:\n  - ${problemas.join('\n  - ')}`,
    );
  }
}
