import {
  mkdirSync,
  mkdtempSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';

const execFileMock = vi.hoisted(() => vi.fn());

vi.mock('node:child_process', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:child_process')>();
  return {
    ...actual,
    execFile: execFileMock,
  };
});

import {
  collectAllFindings,
  collectComplexityFindings,
  collectJscpdFindings,
  collectKnipFindings,
} from '../../src/collectors';

describe('quality-gate collectors', () => {
  it('collects complexity, jscpd, and knip findings with mocked child_process', async () => {
    const repoRoot = mkdtempSync(path.join(tmpdir(), 'qg-collect-'));
    const wsDir = path.join(repoRoot, 'packages', 'demo');
    mkdirSync(wsDir, { recursive: true });
    writeFileSync(path.join(wsDir, 'eslint.config.js'), 'export default [];');
    writeFileSync(path.join(repoRoot, 'AGENTS.md'), '# Agents\n');
    symlinkSync('AGENTS.md', path.join(repoRoot, 'CLAUDE.md'));

    execFileMock.mockImplementation(
      (
        bin: string,
        args: string[],
        _opts: unknown,
        cb: (err: unknown, result?: { stdout: string; stderr: string }) => void
      ) => {
        if (bin.endsWith('eslint')) {
          cb(null, {
            stdout: JSON.stringify([
              {
                filePath: path.join(wsDir, 'src/a.ts'),
                messages: [
                  {
                    ruleId: 'complexity',
                    line: 3,
                    column: 1,
                    message: 'Complexity 16',
                  },
                ],
              },
            ]),
            stderr: '',
          });
          return;
        }
        if (bin.endsWith('jscpd')) {
          const outIdx = args.indexOf('--output');
          const outDir = args[outIdx + 1]!;
          writeFileSync(
            path.join(outDir, 'jscpd-report.json'),
            JSON.stringify({ duplicates: [] })
          );
          cb(null, { stdout: '', stderr: '' });
          return;
        }
        if (bin.endsWith('knip')) {
          cb(
            Object.assign(new Error('non-zero'), {
              stdout: JSON.stringify({
                issues: [
                  {
                    file: 'unused.ts',
                    exports: [{ name: 'dead', line: 1, col: 1 }],
                  },
                ],
              }),
            })
          );
          return;
        }
        cb(new Error(`unexpected bin ${bin}`));
      }
    );

    try {
      const complexity = await collectComplexityFindings(repoRoot);
      expect(complexity).toHaveLength(1);

      const jscpd = await collectJscpdFindings(repoRoot);
      expect(jscpd).toEqual([]);

      const knip = await collectKnipFindings(repoRoot);
      expect(knip).toHaveLength(1);

      const all = await collectAllFindings(repoRoot);
      expect(all).toHaveLength(2);
    } finally {
      rmSync(repoRoot, { recursive: true, force: true });
    }
  });
});
