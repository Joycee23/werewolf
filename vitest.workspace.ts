import type { TestProjectConfiguration } from 'vitest/config';

export default [
  {
    extends: true,
    test: {
      name: 'shared',
      include: ['packages/shared/test/**/*.test.ts'],
    },
  },
  {
    extends: true,
    test: {
      name: 'engine',
      include: ['packages/engine/test/**/*.test.ts'],
    },
  },
  {
    extends: true,
    test: {
      name: 'server',
      include: ['packages/server/test/**/*.test.ts'],
    },
  },
  {
    extends: true,
    test: {
      name: 'client',
      include: ['packages/client/test/**/*.test.ts'],
    },
  },
] satisfies TestProjectConfiguration[];
