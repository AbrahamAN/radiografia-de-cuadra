import { defineConfig } from 'vitest/config';

export default defineConfig({
  esbuild: { target: 'es2022', tsconfigRaw: { compilerOptions: { experimentalDecorators: true, useDefineForClassFields: false } } },
  test: { testTimeout: 60_000, hookTimeout: 60_000 },
});
