import { execFileSync } from 'node:child_process';
import { normalizeRepoPath } from './fingerprint.js';
import type { QualityFinding } from './types.js';

export function formatCiAnnotations(
  findings: QualityFinding[],
  changedFiles: Set<string>
): string[] {
  const normalizedChanged = new Set(
    Array.from(changedFiles, normalizeRepoPath)
  );

  return findings
    .filter((f) => normalizedChanged.has(normalizeRepoPath(f.file)))
    .map((f) => {
      const colPart = f.column !== undefined ? `,col=${f.column}` : '';
      return `::error file=${f.file},line=${f.line}${colPart}::[${f.tool}/${f.rule}] ${f.message}`;
    });
}

function resolveMergeBase(repoRoot: string, baseRef: string): string | null {
  try {
    return execFileSync('git', ['merge-base', baseRef, 'HEAD'], {
      cwd: repoRoot,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  } catch {
    return null;
  }
}

export function getChangedFilesSinceMergeBase(
  repoRoot: string,
  baseRef = process.env.GITHUB_BASE_REF
    ? `origin/${process.env.GITHUB_BASE_REF}`
    : 'origin/main'
): Set<string> {
  const mergeBase =
    resolveMergeBase(repoRoot, baseRef) ??
    resolveMergeBase(repoRoot, 'main') ??
    resolveMergeBase(repoRoot, 'HEAD~1');

  if (!mergeBase) {
    return new Set();
  }

  try {
    const diffOut = execFileSync(
      'git',
      ['diff', '--name-only', '--diff-filter=ACMRT', mergeBase, 'HEAD'],
      {
        cwd: repoRoot,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
      }
    );
    return new Set(
      diffOut
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean)
        .map(normalizeRepoPath)
    );
  } catch {
    return new Set();
  }
}
