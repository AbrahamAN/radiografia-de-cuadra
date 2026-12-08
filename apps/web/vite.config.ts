/// <reference types="vitest/config" />
import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const docs = fileURLToPath(new URL('../../docs', import.meta.url));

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
  test: {
    environment: 'jsdom',
    setupFiles: ['./test/setup.ts'],
    include: ['test/**/*.test.{ts,tsx}'],
    css: false,
  },
});
