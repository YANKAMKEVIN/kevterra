import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

export default defineConfig(({ mode }) => ({
  base: './',
  plugins: mode === 'single' ? [viteSingleFile()] : [],
  // Un seul fichier : le worker est embarqué dans la page au lieu d'être un fichier à côté.
  resolve: mode === 'single'
    ? { alias: [{ find: /^\.\/workerFactory$/, replacement: fileURLToPath(new URL('./src/render/workerFactory.single.ts', import.meta.url)) }] }
    : {},
  // Un seul fichier : worker « classique » (iife), car une page ouverte en local (file://) ne peut pas lancer de worker module.
  worker: { format: mode === 'single' ? 'iife' : 'es' },
  build: {
    outDir: mode === 'single' ? 'dist-single' : 'dist',
    target: 'es2020',
    chunkSizeWarningLimit: 900,
  },
}));
