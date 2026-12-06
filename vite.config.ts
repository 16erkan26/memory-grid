import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  build: {
    target: 'es2022',
    sourcemap: false,
    chunkSizeWarningLimit: 900,
    rolldownOptions: {
      input: 'dev.html',
      output: {
        codeSplitting: {
          groups: [{ name: 'gsap', test: /node_modules[\\/]gsap/ }],
        },
      },
    },
  },
  server: { host: true, open: '/dev.html' },
  // Only the real source entry is scanned (index.html is the built single-file game).
  optimizeDeps: { entries: ['dev.html'] },
});
