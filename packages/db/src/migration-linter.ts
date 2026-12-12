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

const IDENTIFIER = String.raw`(?:"[^"]+"|[A-Za-z_][\w$]*)`;
const QUALIFIED_IDENTIFIER = String.raw`(?:${IDENTIFIER}\s*\.\s*)?${IDENTIFIER}`;
const DROP_CONSTRAINT_STATEMENT_RE = new RegExp(
  String.raw`^ALTER\s+TABLE\s+(?:ONLY\s+)?(${QUALIFIED_IDENTIFIER})\s+DROP\s+CONSTRAINT\s+(?:IF\s+EXISTS\s+)?(${IDENTIFIER})`,
  'i'
);
const ADD_CHECK_CONSTRAINT_STATEMENT_RE = new RegExp(
  String.raw`^ALTER\s+TABLE\s+(?:ONLY\s+)?(${QUALIFIED_IDENTIFIER})\s+ADD\s+CONSTRAINT\s+(${IDENTIFIER})\s+CHECK\b`,
  'i'
);

function normalizeIdentifier(identifier: string): string {
  return identifier
    .replace(/"/g, '')
    .replace(/\s+/g, '')
    .toLowerCase()
    .replace(/^public\./, '');
}

function constraintPairKey(
  statements: Array<{ text: string }>,
  index: number
): string | null {
  const drop = DROP_CONSTRAINT_STATEMENT_RE.exec(statements[index]?.text ?? '');
  const add = ADD_CHECK_CONSTRAINT_STATEMENT_RE.exec(
    statements[index + 1]?.text ?? ''
  );
  if (!drop || !add) {
    return null;
  }
  const table = normalizeIdentifier(drop[1] ?? '');
  const name = normalizeIdentifier(drop[2] ?? '');
  if (table !== normalizeIdentifier(add[1] ?? '')) {
    return null;
  }
  if (name !== normalizeIdentifier(add[2] ?? '')) {
    return null;
  }
  return `${table}.${name}`;
}

// PostgreSQL cannot alter a CHECK expression in place (ALTER CONSTRAINT covers
// only deferrability and enforceability), so widening one is always a DROP plus
// ADD. DDL is transactional, so the pair applies atomically. Names that the
// previous snapshot records as a foreign key, unique, or primary key are not
// exempt, so this cannot hide a dropped key behind a same-named CHECK.
function safeConstraintReplacementIndices(
  statements: Array<{ text: string }>,
  knownNonCheckConstraints: ReadonlySet<string> | undefined
): Set<number> {
  const safe = new Set<number>();
  for (let index = 0; index < statements.length - 1; index += 1) {
    const key = constraintPairKey(statements, index);
    if (key === null || knownNonCheckConstraints?.has(key)) {
      continue;
    }
    safe.add(index);
  }
  return safe;
}

const SNAPSHOT_FILE_RE = /^(\d{4})_snapshot\.json$/;

type SnapshotConstraintNames = Record<string, unknown>;

type SnapshotTable = {
  name?: unknown;
  foreignKeys?: SnapshotConstraintNames;
  uniqueConstraints?: SnapshotConstraintNames;
  primaryKeys?: SnapshotConstraintNames;
};

type SnapshotFile = {
  tables?: Record<string, SnapshotTable>;
};

function snapshotNonCheckConstraintNames(snapshot: SnapshotFile): Set<string> {
  const names = new Set<string>();
  for (const [key, table] of Object.entries(snapshot.tables ?? {})) {
    const tableName =
      typeof table?.name === 'string'
        ? normalizeIdentifier(table.name)
        : normalizeIdentifier(key.split('.').pop() ?? '');
    const groups = [
      table?.foreignKeys,
      table?.uniqueConstraints,
      table?.primaryKeys,
    ];
    for (const constraints of groups) {
      for (const name of Object.keys(constraints ?? {})) {
        names.add(`${tableName}.${normalizeIdentifier(name)}`);
      }
    }
  }
  return names;
}

function nonCheckConstraintsBefore(
  migrationsDir: string,
  beforeIndex: number
): ReadonlySet<string> | undefined {
  const metaDir = path.join(migrationsDir, 'meta');
  let entries: string[];
  try {
    entries = readdirSync(metaDir);
  } catch {
    return undefined;
  }
  const latest = entries
    .flatMap((name) => {
      const match = SNAPSHOT_FILE_RE.exec(name);
      return match
        ? [{ name, index: Number.parseInt(match[1] ?? '', 10) }]
        : [];
    })
    .filter(({ index }) => index < beforeIndex)
    .sort((left, right) => right.index - left.index)[0];
  if (!latest) return undefined;
  const snapshot = JSON.parse(
    readFileSync(path.join(metaDir, latest.name), 'utf8')
  ) as SnapshotFile;
  return snapshotNonCheckConstraintNames(snapshot);
}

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
  fileName: string,
  knownNonCheckConstraints?: ReadonlySet<string>
): MigrationViolation[] {
  const cleaned = stripSqlCommentsPreservingNewlines(sql);
  const statements = splitSqlStatements(cleaned);
  const safeReplacementDrops = safeConstraintReplacementIndices(
    statements,
    knownNonCheckConstraints
  );
  const violations: MigrationViolation[] = [];

  for (const [index, stmt] of statements.entries()) {
    const normalized = stmt.text.replace(/\s+/g, ' ').trim();
    for (const spec of DDL_RULES) {
      if (spec.rule === 'drop-constraint' && safeReplacementDrops.has(index)) {
        continue;
      }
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
    const index = Number.parseInt(
      MIGRATION_FILE_PREFIX_RE.exec(fileName)?.[1] ?? '',
      10
    );
    violations.push(
      ...lintMigrationSql(
        sql,
        fileName,
        nonCheckConstraintsBefore(migrationsDir, index)
      )
    );
  }

  return { filesChecked, violations };
}
