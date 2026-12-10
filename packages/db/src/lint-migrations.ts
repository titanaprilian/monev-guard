import path from 'node:path';
import { lintMigrationsDirectory } from './migration-linter';

const migrationsDir = path.resolve(import.meta.dirname, '../drizzle');
const result = lintMigrationsDirectory(migrationsDir);

if (result.violations.length > 0) {
  for (const violation of result.violations) {
    console.error(
      `[migration-linter] ${violation.file}:${violation.line} [${violation.rule}] ${violation.message}`
    );
  }
  process.exit(1);
}

console.log(
  `[migration-linter] Passed (${result.filesChecked.length} migration file(s) checked).`
);
