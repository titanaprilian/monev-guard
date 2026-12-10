import { createReactConfig } from '@repo/config-eslint';

export default createReactConfig({
  tsconfigRootDir: import.meta.dirname,
  enableDeepModules: true,
  ignores: ['.tanstack', 'src/routeTree.gen.ts'],
});
