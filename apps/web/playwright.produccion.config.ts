import { defineConfig, devices } from '@playwright/test';

/**
 * Prueba de humo contra la web PUBLICADA (sin servidor local, sin API simulada).
 *   URL_PRODUCCION=https://radiografia-de-cuadra.vercel.app npx playwright test -c playwright.produccion.config.ts
 */
const URL = process.env['URL_PRODUCCION'];
if (!URL) throw new Error('Definí URL_PRODUCCION, por ejemplo https://radiografia-de-cuadra.vercel.app');

export default defineConfig({
  testDir: './e2e-produccion',
  timeout: 90_000,
  expect: { timeout: 20_000 },
  fullyParallel: false, // la API tiene un límite de 20 pedidos por minuto por IP: no se la apura
  workers: 1,
  retries: 1,
  reporter: [['list']],
  use: { baseURL: URL, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires', trace: 'retain-on-failure' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
});
