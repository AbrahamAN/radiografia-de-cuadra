import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test, type Page } from '@playwright/test';
import { simularApi } from './ayudas';

/**
 * Genera las capturas del README en docs/capturas. Solo corre con CAPTURAS=1:
 *   CAPTURAS=1 npx playwright test e2e/capturas.spec.ts
 * Usa las respuestas reales de la API (docs/ejemplos) y el mapa real de OpenFreeMap.
 */
test.skip(!process.env['CAPTURAS'], 'solo con CAPTURAS=1');

const SALIDA = resolve(dirname(fileURLToPath(import.meta.url)), '../../../docs/capturas');
mkdirSync(SALIDA, { recursive: true });

test.use({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });

async function esperarMapa(page: Page): Promise<void> {
  await expect(page.locator('canvas.maplibregl-canvas')).toBeVisible({ timeout: 30_000 });
  await page.waitForResponse((r) => /tiles\.openfreemap\.org\/planet\/.+\.pbf/.test(r.url()) && r.ok(), { timeout: 30_000 });
  await page.waitForTimeout(2_500); // que termine de pintar los tiles
}

for (const tema of ['claro', 'oscuro'] as const) {
  test.describe(`capturas en tema ${tema}`, () => {
    test.beforeEach(async ({ page }) => {
      await page.emulateMedia({ colorScheme: tema === 'oscuro' ? 'dark' : 'light' });
      await simularApi(page);
    });

    test('inicio: el mapa de la Ciudad', async ({ page }) => {
      test.setTimeout(90_000);
      await page.goto('/');
      await page.getByRole('heading', { level: 1 }).waitFor();
      await esperarMapa(page);
      await page.screenshot({ path: `${SALIDA}/inicio-${tema}.png` });
    });

    test('inicio en un teléfono', async ({ page }) => {
      test.setTimeout(90_000);
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto('/?direccion=Av.+Corrientes+1234');
      await page.getByRole('button', { name: 'Ampliar el informe' }).waitFor(); // la hoja cerrada tapa las tarjetas
      await page.getByRole('list', { name: 'Resumen' }).waitFor();
      await esperarMapa(page);
      await page.screenshot({ path: `${SALIDA}/telefono-${tema}.png` });
    });

    test('informe con mapa', async ({ page }) => {
      test.setTimeout(90_000);
      await page.goto('/?direccion=Av.+Corrientes+1234');
      await page.getByRole('region', { name: 'Subte más cercano' }).waitFor();
      await esperarMapa(page);
      await page.screenshot({ path: `${SALIDA}/informe-${tema}.png` });
    });

    test('informe con el radio cortado por el límite', async ({ page }) => {
      test.setTimeout(90_000);
      await page.goto('/?direccion=Av.+Don+Pedro+de+Mendoza+1500');
      await page.getByRole('region', { name: 'Subte más cercano' }).waitFor();
      await esperarMapa(page);
      await page.screenshot({ path: `${SALIDA}/informe-radio-cortado-${tema}.png` });
    });

    test('catálogo del sistema de diseño', async ({ page }) => {
      await page.goto('/sistema-de-diseno');
      await page.getByRole('heading', { level: 1 }).waitFor();
      await page.screenshot({ path: `${SALIDA}/sistema-de-diseno-${tema}.png`, fullPage: true });
    });
  });
}

/** La imagen que se ve al compartir el enlace: 1200 x 630, la medida que piden LinkedIn y las redes. */
test('vista previa para compartir el enlace', async ({ page }) => {
  test.setTimeout(90_000);
  await page.emulateMedia({ colorScheme: 'light' });
  await simularApi(page);
  await page.setViewportSize({ width: 1200, height: 630 });
  await page.goto('/?direccion=Av.+Corrientes+1234');
  await page.getByRole('region', { name: 'Subte más cercano' }).waitFor();
  await esperarMapa(page);
  await page.screenshot({ path: resolve(dirname(fileURLToPath(import.meta.url)), '../public/vista-previa.png') });
});

test('estados de error (claro)', async ({ page }) => {
  await simularApi(page, () => ({ tipo: 'error', estado: 404, codigo: 'DIRECCION_NO_ENCONTRADA', mensaje: 'Calle inexistente: Corrientes 99999, CABA' }));
  await page.goto('/?direccion=Corrientes+99999');
  await page.getByRole('alert').filter({ hasText: 'No encontramos' }).waitFor();
  await page.screenshot({ path: `${SALIDA}/error-direccion-no-encontrada.png`, clip: { x: 0, y: 0, width: 1280, height: 520 } });
});
