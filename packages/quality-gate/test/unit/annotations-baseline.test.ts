import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  formatCiAnnotations,
  getChangedFilesSinceMergeBase,
} from '../../src/annotations';
import {
  buildNextBaseline,
  hasValidMetadata,
  readBaseline,
  writeBaseline,
} from '../../src/baseline';
import type { BaselineEntry, QualityFinding } from '../../src/types';

describe('quality-gate annotations and baseline', () => {
  it('formats CI annotations only for changed files', () => {
    const findings: QualityFinding[] = [
      {
        fingerprint: 'fp1',
        tool: 'complexity',
        rule: 'complexity',
        file: 'apps/backend/src/app.ts',
        line: 10,
        column: 3,
        message: 'too complex',
        severity: 'error',
      },
      {
        fingerprint: 'fp2',
        tool: 'knip',
        rule: 'unused-export',
        file: 'apps/web/src/other.ts',
        line: 5,
        message: 'unused',
        severity: 'error',
      },
    ];

    const lines = formatCiAnnotations(
      findings,
      new Set(['./apps/backend/src/app.ts'])
    );
    expect(lines).toEqual([
      '::error file=apps/backend/src/app.ts,line=10,col=3::[complexity/complexity] too complex',
    ]);
  });

  it('returns empty set when merge-base cannot be resolved in a non-git dir', () => {
    const tempDir = mkdtempSync(path.join(tmpdir(), 'qg-nogit-'));
    try {
      expect(getChangedFilesSinceMergeBase(tempDir)).toEqual(new Set());
    } finally {
      rmSync(tempDir, { recursive: true, force: true });
    }
  });

  it('reads, validates, updates, and writes baseline files', () => {
    const tempDir = mkdtempSync(path.join(tmpdir(), 'qg-base-'));
    const baselinePath = path.join(tempDir, 'baseline.json');

    try {
      expect(readBaseline(baselinePath)).toEqual([]);

      writeFileSync(baselinePath, '   ', 'utf8');
      expect(readBaseline(baselinePath)).toEqual([]);

      writeFileSync(baselinePath, '{"not":"array"}', 'utf8');
      expect(() => readBaseline(baselinePath)).toThrow('expected a JSON array');

      const finding: QualityFinding = {
        fingerprint: 'fp-new',
        tool: 'jscpd',
        rule: 'duplicate',
        file: 'a.ts',
        line: 1,
        message: 'dup',
        severity: 'error',
      };
      const staleEntry: BaselineEntry = {
        fingerprint: 'fp-stale',
        tool: 'knip',
        rule: 'unused',
        file: 'b.ts',
        message: 'old',
        reason: 'legacy',
        reviewed_by: 'alice',
        created_at: '2026-01-01T00:00:00.000Z',
      };

      const next = buildNextBaseline(
        [finding, finding],
        [staleEntry],
        'known debt',
        'reviewer',
        '2026-01-02T00:00:00.000Z'
      );
      expect(next.addedCount).toBe(1);
      expect(next.prunedCount).toBe(1);
      expect(next.entries).toHaveLength(1);
      expect(hasValidMetadata(next.entries[0]!)).toBe(true);
      expect(hasValidMetadata({ ...next.entries[0]!, reason: '   ' })).toBe(
        false
      );

      writeBaseline(baselinePath, next.entries);
      expect(readBaseline(baselinePath)).toEqual(next.entries);
    } finally {
      rmSync(tempDir, { recursive: true, force: true });
    }
  });
});
