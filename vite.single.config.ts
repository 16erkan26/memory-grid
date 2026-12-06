import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

/**
 * Builds the whole game into ONE self-contained HTML file (JS, CSS and favicon inlined),
 * so it runs by simply double-clicking it — no server needed.
 */
export default defineConfig({
  base: './',
  publicDir: false,
  plugins: [viteSingleFile({ removeViteModuleLoader: true })],
  build: {
    target: 'es2022',
    outDir: 'dist-single',
    emptyOutDir: true,
    assetsInlineLimit: 100_000_000,
    cssCodeSplit: false,
    chunkSizeWarningLimit: 5000,
    rolldownOptions: { input: 'dev.html' },
  },
});
