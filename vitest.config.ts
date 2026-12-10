import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';
import projects from './vitest.workspace.js';

export default defineConfig({
  resolve: {
    alias: {
      '@masoi/shared': fileURLToPath(new URL('./packages/shared/src/index.ts', import.meta.url)),
      '@masoi/engine': fileURLToPath(new URL('./packages/engine/src/index.ts', import.meta.url)),
    },
  },
  test: { projects },
});
