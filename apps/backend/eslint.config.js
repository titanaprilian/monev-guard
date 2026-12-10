import { createBaseConfig } from '@repo/config-eslint';

export default createBaseConfig({
  tsconfigRootDir: import.meta.dirname,
  enableDeepModules: true,
  rules: {
    'no-console': 'off',
  },
});
