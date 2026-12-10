import { describe, expect, it } from 'vitest';
import {
  parseEslintComplexityReport,
  parseJscpdReport,
  parseKnipReport,
} from '../../src/collectors.js';

describe('parseEslintComplexityReport', () => {
  it('extracts only complexity rule findings with repo-relative paths', () => {
    const raw = JSON.stringify([
      {
        filePath: '/repo/apps/web/src/Shell.tsx',
        messages: [
          {
            ruleId: 'complexity',
            severity: 2,
            message:
              "Function 'Shell' has a complexity of 29. Maximum allowed is 15.",
            line: 10,
            column: 8,
          },
          {
            ruleId: '@typescript-eslint/no-unused-vars',
            severity: 1,
            message: 'Unused var',
            line: 5,
            column: 7,
          },
        ],
      },
    ]);

    const findings = parseEslintComplexityReport(raw, '/repo');

    expect(findings).toHaveLength(1);
    expect(findings[0]).toMatchObject({
      tool: 'complexity',
      rule: 'complexity',
      file: 'apps/web/src/Shell.tsx',
      line: 10,
      column: 8,
      severity: 'error',
    });
  });
});

describe('parseJscpdReport', () => {
  it('extracts duplication findings with token and line counts', () => {
    const raw = JSON.stringify({
      duplicates: [
        {
          format: 'typescript',
          lines: 12,
          tokens: 65,
          fragment: 'const a = 1;\nconst b = 2;',
          firstFile: {
            name: 'apps/backend/src/a.ts',
            start: 10,
            startLoc: { line: 10, column: 1 },
          },
          secondFile: {
            name: 'apps/backend/src/b.ts',
            start: 20,
            startLoc: { line: 20, column: 1 },
          },
        },
      ],
    });

    const findings = parseJscpdReport(raw);

    expect(findings).toHaveLength(1);
    expect(findings[0]).toMatchObject({
      tool: 'jscpd',
      rule: 'duplication',
      file: 'apps/backend/src/a.ts',
      line: 10,
      column: 1,
      severity: 'error',
    });
    expect(findings[0]?.message).toContain('65 tokens');
    expect(findings[0]?.message).toContain('apps/backend/src/b.ts:20');
  });
});

describe('parseKnipReport', () => {
  it('extracts unused files, exports, types, and dependencies', () => {
    const raw = JSON.stringify({
      issues: [
        {
          file: 'apps/backend/src/dead.ts',
          files: [{ name: 'apps/backend/src/dead.ts' }],
          exports: [{ name: 'unusedFn', line: 4, col: 14 }],
          types: [{ name: 'UnusedType', line: 8, col: 13 }],
          dependencies: [{ name: 'unused-pkg', line: 12, col: 5 }],
        },
      ],
    });

    const findings = parseKnipReport(raw);

    expect(findings).toHaveLength(4);
    expect(findings.map((f) => f.rule)).toEqual([
      'unused-file',
      'unused-export',
      'unused-type',
      'unused-dependency',
    ]);
    expect(findings[1]).toMatchObject({
      file: 'apps/backend/src/dead.ts',
      line: 4,
      column: 14,
    });
  });
});
