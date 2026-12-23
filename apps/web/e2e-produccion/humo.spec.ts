import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const AQUI = dirname(fileURLToPath(import.meta.url));
const { ejemplos } = JSON.parse(readFileSync(resolve(AQUI, '../../../docs/ejemplos/direcciones.json'), 'utf8')) as {
  ejemplos: { direccion: string; esperado: { delitos: number; ruido: number; subteMetros: number } }[];
};
const corrientes = ejemplos[0]!;

function vigilar(page: import('@playwright/test').Page): string[] {
  const errores: string[] = [];
  page.on('console', (m) => m.type() === 'error' && errores.push(`consola: ${m.text()}`));
  page.on('pageerror', (e) => errores.push(`página: ${e.message}`));
  return errores;
}

test.describe('humo contra la web publicada (API real, base real, mapa real)', () => {
  test('es pública: no redirige a un login de Vercel y carga la portada', async ({ page }) => {
    const errores = vigilar(page);
    const r = await page.goto('/');
    expect(r?.status()).toBe(200);
    expect(page.url()).not.toMatch(/vercel\.com\/(login|sso)/);
    await expect(page.getByRole('heading', { level: 1, name: 'Radiografía de la cuadra' })).toBeVisible();
    await expect(page.getByRole('region', { name: /ejemplo/i }).getByRole('link')).toHaveCount(6);
    expect(errores).toEqual([]);
  });

  test('cabeceras de seguridad y caché de los archivos con hash', async ({ request, page }) => {
    const r = await request.get('/');
    expect(r.headers()['x-content-type-options']).toBe('nosniff');
    expect(r.headers()['x-frame-options']).toBe('DENY');
    expect(r.headers()['referrer-policy']).toBe('strict-origin-when-cross-origin');
    expect(r.headers()['x-powered-by']).toBeUndefined();
    expect(r.headers()['content-security-policy']).toContain("script-src 'self'");
    await page.goto('/');
    const js = await page.evaluate(() => [...document.querySelectorAll('script[src]')].map((s) => (s as HTMLScriptElement).src).find((u) => u.includes('/assets/'))!);
    const a = await request.get(js);
    expect(a.headers()['cache-control']).toContain('immutable');
  });

  test(`el informe real de ${corrientes.direccion} trae los números verificados, con mapa y sin errores de consola`, async ({ page }) => {
    const errores = vigilar(page);
    await page.goto('/');
    await page.getByRole('link', { name: new RegExp(corrientes.direccion) }).first().click();
    await expect(page.getByRole('region', { name: 'Delitos registrados' })).toBeVisible({ timeout: 45_000 });
    for (const t of ['Reclamos por ruido', 'Anegamiento (relevamiento de 2019)', 'Subte más cercano']) {
      await expect(page.getByRole('region', { name: t })).toBeVisible();
    }
    const delitos = page.getByRole('region', { name: 'Delitos registrados' });
    await expect(delitos).toContainText(String(corrientes.esperado.delitos));
    await expect(page.getByRole('region', { name: 'Reclamos por ruido' })).toContainText(String(corrientes.esperado.ruido));
    await expect(page.getByRole('region', { name: 'Subte más cercano' })).toContainText(`${corrientes.esperado.subteMetros}`);

    // Mapa real con tiles reales.
    const mapa = page.getByRole('region', { name: /Mapa de la Ciudad/ });
    await expect(mapa.locator('canvas.maplibregl-canvas')).toBeVisible({ timeout: 30_000 });
    await expect(mapa.locator('[aria-label="El lugar elegido"]')).toBeVisible();
    // La atribución del estilo se completa cuando llegan los tiles: se espera a que aparezca antes de contarla.
    const control = mapa.locator('.maplibregl-ctrl-attrib');
    await expect(control).toContainText('OpenFreeMap', { timeout: 30_000 });
    expect((await control.textContent())!.match(/OpenFreeMap/g)).toHaveLength(1);
    expect(errores).toEqual([]);
  });

  test('accesibilidad (axe, WCAG A y AA) sobre el informe publicado, con el mapa dibujado y sin excluir nada', async ({ page }) => {
    await page.goto('/?direccion=Honduras+5000');
    await expect(page.getByRole('region', { name: 'Subte más cercano' })).toBeVisible({ timeout: 45_000 });
    await expect(page.locator('canvas.maplibregl-canvas')).toBeVisible({ timeout: 30_000 });
    const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
    expect(r.violations.map((v) => ({ regla: v.id, nodos: v.nodes.map((n) => n.target.join(' ')).slice(0, 2) }))).toEqual([]);
  });

  test('recarga directa en un informe y cambio de radio contra la API real', async ({ page }) => {
    await page.goto('/?direccion=Av.+Triunvirato+4000&radio=200');
    await expect(page.getByRole('radio', { name: '200 m' })).toBeChecked();
    await expect(page.getByRole('region', { name: 'Delitos registrados' })).toBeVisible({ timeout: 45_000 });
    await page.getByRole('radio', { name: '400 m' }).click();
    await expect(page).toHaveURL(/radio=400/);
    await expect(page.getByText(/dentro de 400 m/).first()).toBeVisible({ timeout: 45_000 });
  });

  test('tocar el mapa real elige un lugar y trae su informe real (por punto, sin geocodificar)', async ({ page }) => {
    const errores = vigilar(page);
    await page.goto('/');
    const lienzo = page.locator('canvas.maplibregl-canvas');
    await expect(lienzo).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText(/tocá el mapa o buscá una dirección/)).toBeVisible();
    // "Elegir el centro del mapa": con la vista inicial, el centro cae dentro de la Ciudad.
    await page.getByRole('button', { name: 'Elegir el centro del mapa' }).click();
    await expect(page).toHaveURL(/\?lat=-34\.\d+&lon=-58\.\d+&radio=300/);
    await expect(page.getByRole('region', { name: 'Delitos registrados' })).toBeVisible({ timeout: 45_000 });
    await expect(page.getByRole('heading', { level: 1, name: 'Lugar elegido en el mapa' })).toBeVisible();
    await expect(page.locator('[aria-label="El lugar elegido"]')).toBeVisible();
    expect(errores).toEqual([]);
  });

  test('una dirección inexistente muestra un mensaje claro y ningún código', async ({ page }) => {
    await page.goto('/?direccion=asdf');
    const alerta = page.getByRole('alert').filter({ hasText: 'No encontramos esa dirección' });
    await expect(alerta).toBeVisible({ timeout: 45_000 });
    await expect(alerta).not.toContainText(/[A-Z]{3,}_[A-Z_]{3,}/);
  });

  test('una ruta que no existe y el catálogo del sistema de diseño', async ({ page }) => {
    await page.goto('/ruta-que-no-existe');
    await expect(page.getByRole('heading', { name: 'No encontramos esa página' })).toBeVisible();
    await page.goto('/sistema-de-diseno');
    await expect(page.getByRole('heading', { level: 1, name: 'Sistema de diseño' })).toBeVisible();
  });

  test.describe('a 320 px', () => {
    test.use({ viewport: { width: 320, height: 640 } });
    test('el informe no tiene scroll horizontal', async ({ page }) => {
      // Por punto del mapa y no por dirección: así la prueba no depende de que USIG esté arriba.
      await page.goto('/?lat=-34.60371&lon=-58.38156');
      // La hoja del informe arranca cerrada en un teléfono: se la abre para medir también las tarjetas.
      await page.getByRole('button', { name: 'Ampliar el informe' }).click();
      await expect(page.getByRole('region', { name: 'Subte más cercano' })).toBeVisible({ timeout: 45_000 });
      const { scroll, ancho } = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, ancho: document.documentElement.clientWidth }));
      expect(scroll).toBeLessThanOrEqual(ancho);
    });
  });
});
