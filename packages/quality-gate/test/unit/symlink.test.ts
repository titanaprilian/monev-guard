import {
  mkdirSync,
  mkdtempSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { collectSymlinkFindings } from '../../src/collectors';

describe('collectSymlinkFindings', () => {
  const tempDirs: string[] = [];

  function makeTempRepo(): string {
    const dir = mkdtempSync(path.join(tmpdir(), 'qg-symlink-'));
    tempDirs.push(dir);
    return dir;
  }

  afterEach(() => {
    while (tempDirs.length > 0) {
      const dir = tempDirs.pop()!;
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('returns no findings when CLAUDE.md is a symlink to existing AGENTS.md', () => {
    const repoRoot = makeTempRepo();
    writeFileSync(path.join(repoRoot, 'AGENTS.md'), '# Agents\n');
    symlinkSync('AGENTS.md', path.join(repoRoot, 'CLAUDE.md'));

    expect(collectSymlinkFindings(repoRoot)).toEqual([]);
  });

  it('reports a finding when CLAUDE.md is missing', () => {
    const repoRoot = makeTempRepo();
    writeFileSync(path.join(repoRoot, 'AGENTS.md'), '# Agents\n');

    const findings = collectSymlinkFindings(repoRoot);
    expect(findings).toHaveLength(1);
    expect(findings[0]).toMatchObject({
      tool: 'symlink',
      rule: 'claude-md-symlink',
      file: 'CLAUDE.md',
      severity: 'error',
    });
  });

  it('reports a finding when CLAUDE.md is a regular file instead of a symlink', () => {
    const repoRoot = makeTempRepo();
    writeFileSync(path.join(repoRoot, 'AGENTS.md'), '# Agents\n');
    writeFileSync(path.join(repoRoot, 'CLAUDE.md'), '# Diverged copy\n');

    const findings = collectSymlinkFindings(repoRoot);
    expect(findings).toHaveLength(1);
    expect(findings[0]?.rule).toBe('claude-md-symlink');
  });

  it('reports a finding when CLAUDE.md points to a different target', () => {
    const repoRoot = makeTempRepo();
    writeFileSync(path.join(repoRoot, 'AGENTS.md'), '# Agents\n');
    writeFileSync(path.join(repoRoot, 'OTHER.md'), '# Other\n');
    symlinkSync('OTHER.md', path.join(repoRoot, 'CLAUDE.md'));

    const findings = collectSymlinkFindings(repoRoot);
    expect(findings).toHaveLength(1);
    expect(findings[0]?.rule).toBe('claude-md-symlink');
  });

  it('reports a finding when AGENTS.md target does not exist', () => {
    const repoRoot = makeTempRepo();
    mkdirSync(repoRoot, { recursive: true });
    symlinkSync('AGENTS.md', path.join(repoRoot, 'CLAUDE.md'));

    const findings = collectSymlinkFindings(repoRoot);
    expect(findings).toHaveLength(1);
    expect(findings[0]?.rule).toBe('claude-md-symlink');
  });
});
