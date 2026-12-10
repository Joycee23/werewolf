import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  envDir: fileURLToPath(new URL('../..', import.meta.url)),
  envPrefix: ['VITE_', 'MASOI_SERVER_URL'],
  resolve: {
    alias: { '@masoi/shared': fileURLToPath(new URL('../shared/src/index.ts', import.meta.url)) },
  },
  server: {
    proxy: {
      '/socket': { target: 'ws://127.0.0.1:' + (process.env.PORT ?? '8787'), ws: true },
    },
  },
});
