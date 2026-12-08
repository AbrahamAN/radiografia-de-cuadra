import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { simularApi } from './ayudas';

/** Reglas WCAG 2.0/2.1 A y AA. El mapa se excluye: son los elementos internos de MapLibre, que no controlamos. */
async function violaciones(page: Page) {
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).exclude('.maplibregl-map').analyze();
  return r.violations.map((v) => ({ regla: v.id, impacto: v.impact, nodos: v.nodes.map((n) => n.target.join(' ')).slice(0, 3) }));
}

const PAGINAS: [string, string, (p: Page) => Promise<void>][] = [
  ['portada', '/', async (p) => void (await p.getByRole('heading', { level: 1 }).waitFor())],
  ['informe', '/informe?direccion=Av.+Corrientes+1234', async (p) => void (await p.getByRole('region', { name: 'Subte más cercano' }).waitFor())],
  ['informe con radio cortado', '/informe?direccion=Av.+Don+Pedro+de+Mendoza+1500', async (p) => void (await p.getByRole('region', { name: 'Subte más cercano' }).waitFor())],
  ['informe sin reclamos', '/informe?direccion=Av.+Casta%C3%B1ares+4000', async (p) => void (await p.getByRole('region', { name: 'Subte más cercano' }).waitFor())],
  ['catálogo', '/sistema-de-diseno', async (p) => void (await p.getByRole('heading', { level: 1 }).waitFor())],
];

test.beforeEach(async ({ page }) => {
  await page.route('**/tiles.openfreemap.org/**', (r) => r.abort());
  await simularApi(page);
});

for (const tema of ['light', 'dark'] as const) {
  for (const [nombre, ruta, esperar] of PAGINAS) {
    test(`axe: ${nombre} en modo ${tema}`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: tema });
      await page.goto(ruta);
      await esperar(page);
      expect(await violaciones(page)).toEqual([]);
    });
  }
}

test('axe: el estado de error y el de carga', async ({ page }) => {
  await simularApi(page, () => ({ tipo: 'error', estado: 404, codigo: 'DIRECCION_NO_ENCONTRADA', mensaje: 'Calle inexistente' }));
  await page.goto('/informe?direccion=Algo+1');
  await page.getByRole('alert').waitFor();
  expect(await violaciones(page)).toEqual([]);
});

test('hay un solo <main>, encabezados en orden y el idioma está declarado', async ({ page }) => {
  await page.goto('/informe?direccion=Av.+Corrientes+1234');
  await page.getByRole('region', { name: 'Subte más cercano' }).waitFor();
  await expect(page.locator('main')).toHaveCount(1);
  await expect(page.locator('html')).toHaveAttribute('lang', 'es-AR');
  await expect(page.locator('h1')).toHaveCount(1);
  const niveles = await page.evaluate(() => [...document.querySelectorAll('h1,h2,h3')].map((h) => Number(h.tagName[1])));
  for (let i = 1; i < niveles.length; i++) expect(niveles[i]! - niveles[i - 1]!).toBeLessThanOrEqual(1);
});

test('todos los controles tienen al menos 44 px de alto', async ({ page }) => {
  await page.goto('/informe?direccion=Av.+Corrientes+1234');
  await page.getByRole('region', { name: 'Subte más cercano' }).waitFor();
  const chicos = await page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('button, input[type="text"], label:has(input[type="radio"])')]
      .map((e) => ({ el: e.tagName + ':' + (e.textContent ?? '').trim().slice(0, 20), alto: e.getBoundingClientRect().height }))
      .filter((x) => x.alto > 0 && x.alto < 43.5),
  );
  expect(chicos).toEqual([]);
});
