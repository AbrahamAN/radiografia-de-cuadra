/// <reference types="vitest/config" />
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const docs = fileURLToPath(new URL('../../docs', import.meta.url));

/**
 * La política de seguridad de contenido vive en vercel.json (es lo que se publica). El servidor de vista previa, que usan los
 * tests e2e, la manda igual: así cualquier cosa que la política bloquee falla en el CI y no recién en producción.
 */
const publicados = (JSON.parse(readFileSync(new URL('../../vercel.json', import.meta.url), 'utf8')) as {
  headers: { headers: { key: string; value: string }[] }[];
}).headers.flatMap((h) => h.headers);
const csp = publicados.find((h) => h.key === 'Content-Security-Policy')?.value;

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { alias: { '@docs': docs } },
  server: {
    port: 5173,
    // En desarrollo la web y la API comparten origen: no hace falta CORS.
    proxy: Object.fromEntries(
      ['/v1', '/docs', '/docs-json'].map((ruta) => [ruta, { target: process.env['API_URL'] ?? 'http://localhost:3456', changeOrigin: true }]),
    ),
    fs: { allow: ['../..'] },
  },
  build: { sourcemap: true },
  preview: { headers: csp ? { 'Content-Security-Policy': csp } : {} },
  test: {
    environment: 'jsdom',
    setupFiles: ['./test/setup.ts'],
    include: ['test/**/*.test.{ts,tsx}'],
    css: false,
  },
});
