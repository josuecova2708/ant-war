import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  build: { target: 'es2022', chunkSizeWarningLimit: 900 },
  server: { port: 5199, strictPort: true },
  preview: { port: 5198, strictPort: true },
});
