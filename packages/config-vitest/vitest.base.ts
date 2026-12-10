import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    include: ['**/*.test.ts', '**/*.test.tsx'],
    testTimeout: 10_000,
    hookTimeout: 10_000,
    coverage: {
      enabled: true,
      provider: 'v8',
      reporter: ['text', 'json-summary', 'json'],
      include: ['src/**/*.{ts,tsx}'],
      exclude: ['src/**/*.d.ts', 'src/**/routeTree.gen.ts'],
      thresholds: {
        lines: 75,
        branches: 70,
      },
    },
  },
});
