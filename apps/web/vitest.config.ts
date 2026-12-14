import path from 'node:path';
import reactPreset from '@repo/config-vitest/vitest.react';
import { defineConfig, mergeConfig } from 'vitest/config';

// A filtered run cannot meet whole-project coverage thresholds, so CI opts in
// to enforcement and local runs only report coverage.
const enforceCoverageThresholds = process.env.COVERAGE_ENFORCE === 'true';

export default mergeConfig(
  reactPreset,
  defineConfig({
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, 'src'),
      },
    },
    test: {
      css: true,
      coverage: {
        exclude: [
          'src/**/*.d.ts',
          'src/**/routeTree.gen.ts',
          'src/main.tsx',
          'src/router.tsx',
        ],
        ...(enforceCoverageThresholds
          ? {
              thresholds: {
                lines: 95,
                statements: 95,
                functions: 95,
                branches: 90,
              },
            }
          : {}),
      },
    },
  })
);
