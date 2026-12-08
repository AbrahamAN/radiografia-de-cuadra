import { defineConfig, devices } from '@playwright/test';

const PUERTO = 4173;

export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: true,
  retries: process.env['CI'] ? 1 : 0,
  // En el CI, además de la lista, los fallos salen como anotaciones del check (legibles sin iniciar sesión en GitHub).
  reporter: process.env['CI'] ? [['list'], ['github']] : [['list']],
  use: {
    baseURL: `http://localhost:${PUERTO}`,
    locale: 'es-AR',
    timezoneId: 'America/Argentina/Buenos_Aires',
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  // Se prueba el build de producción, que es lo que se publica (con su worker de MapLibre y su chunking reales).
  webServer: {
    command: `npm run build && npx vite preview --port ${PUERTO} --strictPort`,
    url: `http://localhost:${PUERTO}`,
    reuseExistingServer: !process.env['CI'],
    timeout: 180_000,
  },
});
