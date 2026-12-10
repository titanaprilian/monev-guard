import { defineConfig, mergeConfig } from 'vitest/config';
import base from './vitest.base.ts';

export default mergeConfig(
  base,
  defineConfig({
    test: {
      environment: 'jsdom',
      globals: true,
      setupFiles: [
        new URL('./vitest.react.setup.ts', import.meta.url).pathname,
      ],
    },
  })
);
