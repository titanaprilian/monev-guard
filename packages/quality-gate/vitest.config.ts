import { defineConfig, mergeConfig } from 'vitest/config';
import nodeConfig from '@repo/config-vitest/vitest.node';

export default mergeConfig(
  nodeConfig,
  defineConfig({
    test: {
      coverage: {
        exclude: ['src/cli.ts'],
      },
    },
  })
);
