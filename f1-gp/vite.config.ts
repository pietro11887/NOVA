import { defineConfig } from 'vite';

export default defineConfig({
  base: './',                 // funziona anche in una sottocartella (es. GitHub Pages)
  publicDir: 'assets',
  server: { host: true },
  build: { target: 'es2022', chunkSizeWarningLimit: 4000 },
  optimizeDeps: { exclude: ['@dimforge/rapier3d-compat'] },
});
