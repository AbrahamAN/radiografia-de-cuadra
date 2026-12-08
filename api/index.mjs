// Función de Vercel: reenvía todo /v1 y /docs a la API de Nest. `npm run build:vercel` genera el archivo que importa.
export { default } from '../apps/api/dist/vercel.mjs';
