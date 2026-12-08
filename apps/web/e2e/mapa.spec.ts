import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { simularApi, vigilarConsola } from './ayudas';

/**
 * El único spec que sale a la red real: dibuja el mapa de verdad con MapLibre 6 y los estilos de OpenFreeMap.
 * Comprueba lo que el verificador encontró: el worker del build, la atribución sin duplicar y los dos estilos.
 */
test.describe('mapa (red real: OpenFreeMap)', () => {
  for (const tema of ['light', 'dark'] as const) {
    test(`se dibuja en modo ${tema}: lienzo, marcadores, una sola atribución y sin errores`, async ({ page }) => {
      test.setTimeout(90_000);
      const errores = vigilarConsola(page);
      await page.emulateMedia({ colorScheme: tema });
      await simularApi(page);

      const estilo = page.waitForResponse((r) => r.url().includes(`tiles.openfreemap.org/styles/${tema === 'dark' ? 'dark' : 'positron'}`), { timeout: 30_000 });
      await page.goto('/informe?direccion=Av.+Corrientes+1234');
      expect((await estilo).ok()).toBe(true);

      const mapa = page.getByRole('region', { name: /Mapa con la dirección/ });
      await expect(mapa.locator('canvas.maplibregl-canvas')).toBeVisible({ timeout: 30_000 });
      await expect(mapa.locator('[aria-label="La dirección"]')).toBeVisible();
      await expect(mapa.locator('[aria-label^="Estación"]')).toBeVisible();

      // Llegaron tiles vectoriales de Buenos Aires.
      await page.waitForResponse((r) => /tiles\.openfreemap\.org\/planet\/.+\.pbf/.test(r.url()) && r.ok(), { timeout: 30_000 });

      // La atribución del estilo aparece una sola vez (agregar customAttribution la duplicaba).
      const atribucion = await mapa.locator('.maplibregl-ctrl-attrib').textContent();
      expect(atribucion!.match(/OpenFreeMap/g)).toHaveLength(1);
      expect(atribucion).toContain('OpenStreetMap');

      // Sin errores de consola. Los warnings (GPU por software, filtros del estilo) son del entorno y no cuentan.
      expect(errores.filter((e) => /Worker|worker/.test(e))).toEqual([]);
      expect(errores).toEqual([]);
    });
  }

  test('al cambiar de tema con el mapa abierto se vuelve a dibujar con el otro estilo', async ({ page }) => {
    test.setTimeout(90_000);
    await page.emulateMedia({ colorScheme: 'light' });
    await simularApi(page);
    await page.goto('/informe?direccion=Av.+Corrientes+1234');
    const lienzo = page.locator('canvas.maplibregl-canvas');
    await expect(lienzo).toBeVisible({ timeout: 30_000 });

    const oscuro = page.waitForResponse((r) => r.url().includes('/styles/dark'), { timeout: 30_000 });
    await page.getByRole('button', { name: /Tema: Automático/ }).click(); // pasa a Claro
    await page.getByRole('button', { name: /Tema: Claro/ }).click(); // pasa a Oscuro
    expect((await oscuro).ok()).toBe(true);
    await expect(lienzo).toBeVisible();
  });

  test('accesibilidad con el mapa real dibujado, sin excluirlo (marcadores con nombre, sin controles anidados)', async ({ page }) => {
    test.setTimeout(90_000);
    await simularApi(page);
    await page.goto('/informe?direccion=Av.+Corrientes+1234');
    await expect(page.locator('canvas.maplibregl-canvas')).toBeVisible({ timeout: 30_000 });
    await page.waitForResponse((r) => /tiles\.openfreemap\.org\/planet\/.+\.pbf/.test(r.url()) && r.ok(), { timeout: 30_000 });
    const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
    expect(r.violations.map((v) => ({ regla: v.id, nodos: v.nodes.map((n) => n.target.join(' ')).slice(0, 3) }))).toEqual([]);
  });

  test('si falla la descarga del chunk del mapa, el informe sigue en pantalla (no queda en blanco)', async ({ page }) => {
    await simularApi(page);
    await page.route('**/assets/Mapa-*.js', (r) => r.abort());
    await page.goto('/informe?direccion=Av.+Corrientes+1234');
    await expect(page.getByText(/No pudimos cargar el mapa/)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Reintentar el mapa' })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Delitos registrados' })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Subte más cercano' })).toBeVisible();
  });

  test('un tile caído no reemplaza el mapa por texto', async ({ page }) => {
    test.setTimeout(90_000);
    await simularApi(page);
    let primero = true;
    await page.route(/tiles\.openfreemap\.org\/planet\/.+\.pbf/, (r) => {
      if (primero) {
        primero = false;
        return r.abort();
      }
      return r.continue();
    });
    await page.goto('/informe?direccion=Av.+Corrientes+1234');
    await expect(page.locator('canvas.maplibregl-canvas')).toBeVisible({ timeout: 30_000 });
    await page.waitForTimeout(3_000);
    await expect(page.getByText(/No pudimos dibujar el mapa/)).toHaveCount(0);
    await expect(page.getByRole('region', { name: /Mapa con la dirección/ })).toBeVisible();
  });

  test('cambiar el radio con el mapa abierto no lo recrea: el estilo se pide una sola vez', async ({ page }) => {
    test.setTimeout(90_000);
    await simularApi(page);
    let estilos = 0;
    page.on('request', (r) => {
      if (r.url().includes('tiles.openfreemap.org/styles/')) estilos++;
    });
    await page.goto('/informe?direccion=Av.+Corrientes+1234');
    await expect(page.locator('canvas.maplibregl-canvas')).toBeVisible({ timeout: 30_000 });
    await page.getByRole('radio', { name: '450 m' }).click();
    await expect(page).toHaveURL(/radio=450/);
    await page.waitForTimeout(1_500);
    expect(estilos).toBe(1);
    await expect(page.locator('canvas.maplibregl-canvas')).toHaveCount(1);
  });

  test('si el mapa no carga (sin red a los tiles), el informe se entiende igual', async ({ page }) => {
    await simularApi(page);
    await page.route('**/tiles.openfreemap.org/**', (r) => r.abort());
    await page.goto('/informe?direccion=Av.+Corrientes+1234');
    await expect(page.getByRole('region', { name: 'Delitos registrados' })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Subte más cercano' })).toBeVisible();
  });
});
