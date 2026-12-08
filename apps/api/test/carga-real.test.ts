import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { informeDesdeConsultas, textosDelInforme } from '@radiografia/dominio';
import { afterAll, describe, expect, it } from 'vitest';
import { ARCHIVOS } from '../src/carga/archivos';
import { cargarDesdeArchivos } from '../src/carga/cargar';
import { ESPERADO } from '../src/carga/expectativas';
import { AdaptadorPostgis } from '../src/persistencia/adaptador-postgis';
import { crearBaseDePrueba } from './ayudas/pglite';

/**
 * Aceptación contra los archivos reales de 2025. Solo corre si DATOS_DIR tiene los cinco archivos
 * (se bajan con `npm run datos:descargar`).
 */
const DIR = process.env['DATOS_DIR'];
const hayDatos = Boolean(DIR) && ARCHIVOS.every((a) => existsSync(join(DIR!, a.nombre)));

describe.skipIf(!hayDatos)('carga de los datos reales 2025', () => {
  let db: Awaited<ReturnType<typeof crearBaseDePrueba>>;
  afterAll(async () => db?.cerrar());

  it('carga, verifica los totales de docs/fuentes.md y responde un informe', async () => {
    db = await crearBaseDePrueba();
    const mensajes: string[] = [];
    const resumen = await cargarDesdeArchivos(db, DIR!, { registrar: (m) => mensajes.push(m) });

    expect(resumen.delitos).toEqual({ ...ESPERADO.delitosPorDefecto, guardadas: ESPERADO.delitosGuardados });
    expect(resumen.ruido).toEqual(ESPERADO.ruido);
    expect(resumen.sectores).toBe(ESPERADO.sectores.total);
    expect(resumen.estaciones).toBe(ESPERADO.estaciones);
    console.log(mensajes.join('\n'));
    console.log(JSON.stringify(resumen.grilla));

    const consultas = new AdaptadorPostgis(db);
    // Av. Corrientes 1234 según USIG.
    const informe = await informeDesdeConsultas(consultas, {
      direccion: 'CORRIENTES AV. 1234, CABA',
      centro: { lat: -34.603939, lon: -58.384222 },
    });
    console.log(textosDelInforme(informe).join('\n'));
    expect(informe.indicadores.delitos.conteo.total).toBeGreaterThan(0);
    expect(informe.indicadores.delitos.comparacion?.puntosGrilla).toBe(resumen.grilla.circuloCompleto[300]);
    expect(informe.advertencias).toEqual([]);

    const { rows } = await db.query<{ fuente: string; filas: number; sha256: string }>(
      'SELECT fuente, filas, sha256 FROM carga_meta ORDER BY fuente',
    );
    expect(rows.map((r) => r.fuente)).toEqual(['delitos', 'inundaciones', 'limite', 'ruido', 'subte']);
    for (const r of rows) expect(r.sha256).toMatch(/^[0-9a-f]{64}$/);
    const ruido = await db.query<{ filas: number; descartadas: number }>("SELECT filas, descartadas FROM carga_meta WHERE fuente = 'ruido'");
    expect(ruido.rows[0]).toEqual({ filas: ESPERADO.ruido.filas, descartadas: ESPERADO.ruido.sinUbicacion });
  }, 900_000);
});
