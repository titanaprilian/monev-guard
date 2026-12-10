import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

export type MigrationViolationRule =
  | 'drop-table'
  | 'drop-column'
  | 'drop-constraint'
  | 'add-not-null-without-default';

export interface MigrationViolation {
  file: string;
  line: number;
  rule: MigrationViolationRule;
  message: string;
  statement: string;
}

export interface MigrationLintResult {
  filesChecked: string[];
  violations: MigrationViolation[];
}

const LEGACY_MIGRATION_MAX_INDEX = 5;

const MIGRATION_FILE_PREFIX_RE = /^(\d{4})_.*\.sql$/;

interface RuleSpec {
  rule: MigrationViolationRule;
  message: string;
  matches: (normalizedSql: string) => boolean;
}

const DDL_RULES: readonly RuleSpec[] = [
  {
    rule: 'drop-table',
    message:
      'Unsafe single-step DROP TABLE detected; follow expand-contract migration steps.',
    matches: (sql) => /\bDROP\s+TABLE\b/i.test(sql),
  },
  {
    rule: 'drop-column',
    message:
      'Unsafe single-step DROP COLUMN detected; stop reading/writing column before contracting.',
    matches: (sql) => /\bDROP\s+COLUMN\b/i.test(sql),
  },
  {
    rule: 'drop-constraint',
    message:
      'Unsafe single-step DROP CONSTRAINT detected; follow expand-contract migration steps.',
    matches: (sql) => /\bDROP\s+CONSTRAINT\b/i.test(sql),
  },
  {
    rule: 'add-not-null-without-default',
    message:
      'Unsafe ADD COLUMN ... NOT NULL without DEFAULT; add nullable or defaulted column first, backfill, then enforce NOT NULL.',
    matches: (sql) =>
      /\bALTER\s+TABLE\b[\s\S]*\bADD\s+(?:COLUMN\s+)?[\s\S]*\bNOT\s+NULL\b/i.test(
        sql
      ) && !/\bDEFAULT\b/i.test(sql),
  },
];

function stripSqlCommentsPreservingNewlines(sql: string): string {
  return sql
    .replace(/\/\*[\s\S]*?\*\//g, (match) => match.replace(/[^\n]/g, ' '))
    .replace(/--[^\n]*/g, (match) => ' '.repeat(match.length));
}

function splitSqlStatements(
  sqlWithoutComments: string
): Array<{ text: string; startLine: number }> {
  const statements: Array<{ text: string; startLine: number }> = [];
  let current = '';
  let startLine = 1;
  let currentLine = 1;
  let inSingleQuote = false;

  for (let i = 0; i < sqlWithoutComments.length; i += 1) {
    const char = sqlWithoutComments[i];
    const nextChar = sqlWithoutComments[i + 1];

    if (char === "'" && !inSingleQuote) {
      inSingleQuote = true;
    } else if (char === "'" && inSingleQuote) {
      if (nextChar === "'") {
        current += "''";
        i += 1;
        continue;
      }
      inSingleQuote = false;
    }

    if (char === '\n') {
      currentLine += 1;
    }

    if (char === ';' && !inSingleQuote) {
      const trimmed = current.trim();
      if (trimmed.length > 0) {
        statements.push({ text: trimmed, startLine });
      }
      current = '';
      startLine = currentLine;
      continue;
    }

    if (current.trim().length === 0 && char !== undefined && /\s/.test(char)) {
      startLine = currentLine;
    }
    current += char;
  }

  const trailing = current.trim();
  if (trailing.length > 0) {
    statements.push({ text: trailing, startLine });
  }

  return statements;
}

export function lintMigrationSql(
  sql: string,
  fileName: string
): MigrationViolation[] {
  const cleaned = stripSqlCommentsPreservingNewlines(sql);
  const statements = splitSqlStatements(cleaned);
  const violations: MigrationViolation[] = [];

  for (const stmt of statements) {
    const normalized = stmt.text.replace(/\s+/g, ' ').trim();
    for (const spec of DDL_RULES) {
      if (spec.matches(normalized)) {
        violations.push({
          file: fileName,
          line: stmt.startLine,
          rule: spec.rule,
          message: spec.message,
          statement: normalized,
        });
      }
    }
  }

  return violations;
}

export function isLegacyMigrationFile(fileName: string): boolean {
  const match = MIGRATION_FILE_PREFIX_RE.exec(fileName);
  if (!match) {
    return false;
  }
  const index = Number.parseInt(match[1] ?? '', 10);
  return index <= LEGACY_MIGRATION_MAX_INDEX;
}

export function lintMigrationsDirectory(
  migrationsDir: string
): MigrationLintResult {
  const entries = readdirSync(migrationsDir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith('.sql'))
    .map((entry) => entry.name)
    .sort();

  const filesChecked: string[] = [];
  const violations: MigrationViolation[] = [];

  for (const fileName of entries) {
    if (isLegacyMigrationFile(fileName)) {
      continue;
    }
    filesChecked.push(fileName);
    const fullPath = path.join(migrationsDir, fileName);
    const sql = readFileSync(fullPath, 'utf8');
    violations.push(...lintMigrationSql(sql, fileName));
  }

  return { filesChecked, violations };
}
