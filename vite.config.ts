import { defineConfig } from 'vitest/config';

export default defineConfig({
  base: './',
  build: { target: 'es2022', chunkSizeWarningLimit: 900 },
  server: { port: 5199, strictPort: true },
  test: { testTimeout: 40000 },
  preview: { port: 5198, strictPort: true },
});
