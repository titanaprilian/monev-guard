import type { ESLint, Linter } from 'eslint';
import prettierConfig from 'eslint-config-prettier';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import { createBaseConfig, type ConfigOptions } from './base.js';

export function createReactConfig(
  options: ConfigOptions = {}
): Linter.Config[] {
  const baseConfigs = createBaseConfig(options);
  const withoutPrettier = baseConfigs.slice(0, -1);

  return [
    ...withoutPrettier,
    {
      files: ['**/*.{ts,tsx}'],
      plugins: {
        'react-hooks': reactHooks as unknown as ESLint.Plugin,
        'react-refresh': reactRefresh as unknown as ESLint.Plugin,
      },
      rules: {
        ...reactHooks.configs.recommended.rules,
        'react-refresh/only-export-components': [
          'warn',
          { allowConstantExport: true },
        ],
      },
    },
    prettierConfig as Linter.Config,
  ];
}
