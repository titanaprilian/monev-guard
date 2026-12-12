import { defineConfig } from 'vitest/config';

// A filtered run cannot meet whole-project coverage thresholds, so CI opts in
// to enforcement and local runs only report coverage.
const enforceCoverageThresholds = process.env.COVERAGE_ENFORCE === 'true';
const coverageThresholds = enforceCoverageThresholds
  ? { lines: 75, branches: 70 }
  : undefined;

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
      ...(coverageThresholds ? { thresholds: coverageThresholds } : {}),
    },
  },
});
