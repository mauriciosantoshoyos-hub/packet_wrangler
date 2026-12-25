import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';

// In dev, API calls go to a running nm on its default port.
export default defineConfig({
  plugins: [svelte()],
  server: { proxy: { '/api': 'http://127.0.0.1:47821' } },
  build: { outDir: 'dist', emptyOutDir: true, assetsInlineLimit: 0 }
});
