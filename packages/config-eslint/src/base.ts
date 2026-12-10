import js from '@eslint/js';
import type { Linter } from 'eslint';
import prettierConfig from 'eslint-config-prettier';
import tseslint from 'typescript-eslint';
import { deepModulesPlugin } from './deep-modules.js';

export interface ConfigOptions {
  tsconfigRootDir?: string;
  ignores?: string[];
  enableDeepModules?: boolean;
  rules?: Linter.RulesRecord;
}

export function createBaseConfig(options: ConfigOptions = {}): Linter.Config[] {
  const {
    tsconfigRootDir,
    ignores = [],
    enableDeepModules = false,
    rules = {},
  } = options;

  const configs: Linter.Config[] = [
    {
      ignores: ['node_modules/', 'dist/', ...ignores],
    },
    js.configs.recommended,
    ...(tseslint.configs.recommended as Linter.Config[]),
    {
      files: ['**/*.{ts,tsx}'],
      languageOptions: {
        parserOptions: {
          projectService: true,
          ...(tsconfigRootDir ? { tsconfigRootDir } : {}),
        },
      },
    },
    {
      files: ['**/*.{js,mjs,cjs}'],
      ...(tseslint.configs.disableTypeChecked as Linter.Config),
    },
    {
      rules: {
        complexity: ['error', 15],
        '@typescript-eslint/no-unused-vars': [
          'warn',
          { argsIgnorePattern: '^_' },
        ],
        ...rules,
      },
    },
  ];

  if (enableDeepModules) {
    configs.push({
      plugins: {
        'deep-modules': deepModulesPlugin,
      },
      rules: {
        'deep-modules/no-cross-module-internal-imports': 'error',
      },
    });
  }

  configs.push(prettierConfig as Linter.Config);

  return configs;
}
