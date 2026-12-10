import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  existsSync,
  lstatSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  readlinkSync,
  rmSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { createFindingFingerprint, normalizeRepoPath } from './fingerprint.js';
import type { QualityFinding } from './types.js';

const execFileAsync = promisify(execFile);

interface EslintMessage {
  ruleId: string | null;
  severity: number;
  message: string;
  line?: number;
  column?: number;
}

interface EslintFileResult {
  filePath: string;
  messages: EslintMessage[];
}

interface JscpdClone {
  format?: string;
  lines: number;
  tokens: number;
  fragment?: string;
  firstFile: {
    name: string;
    start: number;
    startLoc?: { line?: number; column?: number };
  };
  secondFile: {
    name: string;
    start: number;
    startLoc?: { line?: number; column?: number };
  };
}

interface KnipSymbol {
  name: string;
  line?: number;
  col?: number;
}

interface KnipIssue {
  file: string;
  files?: Array<{ name: string }>;
  dependencies?: KnipSymbol[];
  devDependencies?: KnipSymbol[];
  optionalPeerDependencies?: KnipSymbol[];
  unlisted?: KnipSymbol[];
  binaries?: KnipSymbol[];
  unresolved?: KnipSymbol[];
  exports?: KnipSymbol[];
  types?: KnipSymbol[];
}

const KNIP_SYMBOL_CATEGORIES: ReadonlyArray<{
  key: keyof Omit<KnipIssue, 'file' | 'files'>;
  rule: string;
  label: string;
}> = [
  { key: 'exports', rule: 'unused-export', label: 'Unused export' },
  { key: 'types', rule: 'unused-type', label: 'Unused type' },
  {
    key: 'dependencies',
    rule: 'unused-dependency',
    label: 'Unused dependency',
  },
  {
    key: 'devDependencies',
    rule: 'unused-dev-dependency',
    label: 'Unused devDependency',
  },
  {
    key: 'optionalPeerDependencies',
    rule: 'unused-optional-peer-dependency',
    label: 'Unused optionalPeerDependency',
  },
  {
    key: 'unlisted',
    rule: 'unlisted-dependency',
    label: 'Unlisted dependency',
  },
  { key: 'binaries', rule: 'unlisted-binary', label: 'Unlisted binary' },
  { key: 'unresolved', rule: 'unresolved-import', label: 'Unresolved import' },
];

export function parseEslintComplexityReport(
  rawJson: string,
  repoRoot: string
): QualityFinding[] {
  const results = JSON.parse(rawJson) as EslintFileResult[];
  const findings: QualityFinding[] = [];

  for (const entry of results) {
    const relFile = normalizeRepoPath(path.relative(repoRoot, entry.filePath));
    for (const msg of entry.messages) {
      if (msg.ruleId !== 'complexity') {
        continue;
      }
      findings.push({
        fingerprint: createFindingFingerprint({
          tool: 'complexity',
          rule: 'complexity',
          file: relFile,
          identifier: msg.message,
        }),
        tool: 'complexity',
        rule: 'complexity',
        file: relFile,
        line: msg.line ?? 1,
        column: msg.column,
        message: msg.message,
        severity: 'error',
      });
    }
  }

  return findings;
}

export function parseJscpdReport(rawJson: string): QualityFinding[] {
  const report = JSON.parse(rawJson) as { duplicates?: JscpdClone[] };
  const duplicates = report.duplicates ?? [];

  return duplicates.map((clone) => {
    const firstFile = normalizeRepoPath(clone.firstFile.name);
    const secondFile = normalizeRepoPath(clone.secondFile.name);
    const firstLine = clone.firstFile.startLoc?.line ?? clone.firstFile.start;
    const secondLine =
      clone.secondFile.startLoc?.line ?? clone.secondFile.start;
    const fragmentHash = createHash('sha256')
      .update(clone.fragment ?? '')
      .digest('hex')
      .slice(0, 12);

    const message = `Duplicate block (${clone.lines} lines, ${clone.tokens} tokens) also in ${secondFile}:${secondLine}`;

    return {
      fingerprint: createFindingFingerprint({
        tool: 'jscpd',
        rule: 'duplication',
        file: firstFile,
        identifier: `${secondFile}:${clone.lines}:${clone.tokens}:${fragmentHash}`,
      }),
      tool: 'jscpd',
      rule: 'duplication',
      file: firstFile,
      line: firstLine,
      column: clone.firstFile.startLoc?.column,
      message,
      severity: 'error',
    };
  });
}

export function parseKnipReport(rawJson: string): QualityFinding[] {
  const report = JSON.parse(rawJson) as { issues?: KnipIssue[] };
  const issues = report.issues ?? [];
  const findings: QualityFinding[] = [];

  for (const issue of issues) {
    const file = normalizeRepoPath(issue.file);

    for (const unusedFile of issue.files ?? []) {
      const name = normalizeRepoPath(unusedFile.name);
      findings.push({
        fingerprint: createFindingFingerprint({
          tool: 'knip',
          rule: 'unused-file',
          file: name,
          identifier: name,
        }),
        tool: 'knip',
        rule: 'unused-file',
        file: name,
        line: 1,
        message: `Unused file '${name}'`,
        severity: 'error',
      });
    }

    for (const category of KNIP_SYMBOL_CATEGORIES) {
      for (const sym of issue[category.key] ?? []) {
        findings.push({
          fingerprint: createFindingFingerprint({
            tool: 'knip',
            rule: category.rule,
            file,
            identifier: sym.name,
          }),
          tool: 'knip',
          rule: category.rule,
          file,
          line: sym.line ?? 1,
          column: sym.col,
          message: `${category.label} '${sym.name}'`,
          severity: 'error',
        });
      }
    }
  }

  return findings;
}

function findEslintWorkspaces(repoRoot: string): string[] {
  const roots = ['apps', 'packages'];
  const workspaces: string[] = [];

  for (const parent of roots) {
    const parentDir = path.join(repoRoot, parent);
    if (!existsSync(parentDir)) {
      continue;
    }
    for (const entry of readdirSync(parentDir, { withFileTypes: true })) {
      if (!entry.isDirectory()) {
        continue;
      }
      const wsDir = path.join(parentDir, entry.name);
      if (existsSync(path.join(wsDir, 'eslint.config.js'))) {
        workspaces.push(wsDir);
      }
    }
  }

  return workspaces;
}

async function execAllowingNonZero(
  bin: string,
  args: string[],
  cwd: string
): Promise<string> {
  try {
    const { stdout } = await execFileAsync(bin, args, {
      cwd,
      maxBuffer: 20 * 1024 * 1024,
    });
    return stdout;
  } catch (error: unknown) {
    if (
      typeof error === 'object' &&
      error !== null &&
      'stdout' in error &&
      typeof error.stdout === 'string' &&
      error.stdout.trim().length > 0
    ) {
      return error.stdout;
    }
    throw error;
  }
}

function resolveEslintBin(wsDir: string, repoRoot: string): string {
  const localBin = path.join(wsDir, 'node_modules/.bin/eslint');
  if (existsSync(localBin)) {
    return localBin;
  }
  return path.join(repoRoot, 'node_modules/.bin/eslint');
}

export async function collectComplexityFindings(
  repoRoot: string
): Promise<QualityFinding[]> {
  const workspaces = findEslintWorkspaces(repoRoot);
  const perWorkspace = await Promise.all(
    workspaces.map(async (wsDir) => {
      const eslintBin = resolveEslintBin(wsDir, repoRoot);
      const stdout = await execAllowingNonZero(
        eslintBin,
        ['.', '--format', 'json'],
        wsDir
      );
      return parseEslintComplexityReport(stdout, repoRoot);
    })
  );

  return perWorkspace.flat();
}

export async function collectJscpdFindings(
  repoRoot: string
): Promise<QualityFinding[]> {
  const jscpdBin = path.join(repoRoot, 'node_modules/.bin/jscpd');
  const outDir = mkdtempSync(path.join(tmpdir(), 'jscpd-report-'));

  const reportPath = path.join(outDir, 'jscpd-report.json');

  try {
    try {
      await execFileAsync(
        jscpdBin,
        [
          '--config',
          path.join(repoRoot, '.jscpd.json'),
          '--reporters',
          'json',
          '--output',
          outDir,
          '.',
        ],
        { cwd: repoRoot, maxBuffer: 20 * 1024 * 1024 }
      );
    } catch (error: unknown) {
      if (!existsSync(reportPath)) {
        throw error;
      }
    }

    if (!existsSync(reportPath)) {
      return [];
    }

    return parseJscpdReport(readFileSync(reportPath, 'utf8'));
  } finally {
    rmSync(outDir, { recursive: true, force: true });
  }
}

export async function collectKnipFindings(
  repoRoot: string
): Promise<QualityFinding[]> {
  const knipBin = path.join(repoRoot, 'node_modules/.bin/knip');
  const stdout = await execAllowingNonZero(
    knipBin,
    ['--reporter', 'json'],
    repoRoot
  );
  return parseKnipReport(stdout);
}

function createSymlinkFinding(message: string): QualityFinding {
  return {
    fingerprint: createFindingFingerprint({
      tool: 'symlink',
      rule: 'claude-md-symlink',
      file: 'CLAUDE.md',
      identifier: 'CLAUDE.md->AGENTS.md',
    }),
    tool: 'symlink',
    rule: 'claude-md-symlink',
    file: 'CLAUDE.md',
    line: 1,
    message,
    severity: 'error',
  };
}

export function collectSymlinkFindings(repoRoot: string): QualityFinding[] {
  const claudePath = path.join(repoRoot, 'CLAUDE.md');
  const agentsPath = path.join(repoRoot, 'AGENTS.md');

  let stat;
  try {
    stat = lstatSync(claudePath);
  } catch {
    return [
      createSymlinkFinding(
        'CLAUDE.md is missing; expected a symlink to AGENTS.md.'
      ),
    ];
  }

  if (!stat.isSymbolicLink()) {
    return [
      createSymlinkFinding(
        'CLAUDE.md must be a symlink to AGENTS.md, not a regular file or directory.'
      ),
    ];
  }

  const target = readlinkSync(claudePath);
  if (
    path.resolve(repoRoot, target) !== path.resolve(agentsPath) ||
    !existsSync(agentsPath)
  ) {
    return [
      createSymlinkFinding(
        `CLAUDE.md must point to an existing AGENTS.md (found '${target}').`
      ),
    ];
  }

  return [];
}

export async function collectAllFindings(
  repoRoot: string
): Promise<QualityFinding[]> {
  const [complexity, jscpd, knip] = await Promise.all([
    collectComplexityFindings(repoRoot),
    collectJscpdFindings(repoRoot),
    collectKnipFindings(repoRoot),
  ]);

  return [
    ...complexity,
    ...jscpd,
    ...knip,
    ...collectSymlinkFindings(repoRoot),
  ];
}
