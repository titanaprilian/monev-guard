import { describe, expect, it } from 'vitest';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import {
  createFindingFingerprint,
  evaluateQualityGate,
  formatCiAnnotations,
  runQualityGate,
  type BaselineEntry,
  type QualityFinding,
} from '../../src/index.js';

function makeFinding(overrides: Partial<QualityFinding> = {}): QualityFinding {
  const base = {
    tool: 'complexity' as const,
    rule: 'complexity',
    file: 'apps/web/src/Example.tsx',
    line: 10,
    column: 3,
    message:
      "Function 'Example' has a complexity of 18. Maximum allowed is 15.",
    severity: 'error' as const,
    ...overrides,
  };

  return {
    ...base,
    fingerprint:
      overrides.fingerprint ??
      createFindingFingerprint({
        tool: base.tool,
        rule: base.rule,
        file: base.file,
        identifier: base.message,
      }),
  };
}

function makeBaselineEntry(
  finding: QualityFinding,
  overrides: Partial<BaselineEntry> = {}
): BaselineEntry {
  return {
    fingerprint: finding.fingerprint,
    tool: finding.tool,
    rule: finding.rule,
    file: finding.file,
    message: finding.message,
    reason: 'Legacy component pending refactor',
    reviewed_by: 'alice',
    created_at: '2026-12-09T00:00:00.000Z',
    ...overrides,
  };
}

describe('evaluateQualityGate', () => {
  it('passes when there are no findings and an empty baseline', () => {
    const result = evaluateQualityGate([], []);

    expect(result.passed).toBe(true);
    expect(result.newFindings).toEqual([]);
    expect(result.baselinedFindings).toEqual([]);
    expect(result.staleEntries).toEqual([]);
    expect(result.prunedBaseline).toEqual([]);
    expect(result.invalidBaselineEntries).toEqual([]);
  });

  it('passes when all findings match valid baselined debt', () => {
    const finding = makeFinding();
    const baseline = [makeBaselineEntry(finding)];

    const result = evaluateQualityGate([finding], baseline);

    expect(result.passed).toBe(true);
    expect(result.newFindings).toEqual([]);
    expect(result.baselinedFindings).toEqual([finding]);
    expect(result.staleEntries).toEqual([]);
  });

  it('fails when new or worsened debt appears', () => {
    const legacy = makeFinding({
      message:
        "Function 'Example' has a complexity of 16. Maximum allowed is 15.",
    });
    const worsened = makeFinding({
      message:
        "Function 'Example' has a complexity of 20. Maximum allowed is 15.",
    });
    const baseline = [makeBaselineEntry(legacy)];

    const result = evaluateQualityGate([worsened], baseline);

    expect(result.passed).toBe(false);
    expect(result.newFindings).toEqual([worsened]);
    expect(result.staleEntries).toEqual(baseline);
    expect(result.prunedBaseline).toEqual([]);
  });

  it('prunes stale entries when baselined debt is resolved', () => {
    const resolved = makeFinding({ file: 'apps/web/src/Resolved.tsx' });
    const remaining = makeFinding({ file: 'apps/web/src/Remaining.tsx' });
    const baseline = [
      makeBaselineEntry(resolved),
      makeBaselineEntry(remaining),
    ];

    const result = evaluateQualityGate([remaining], baseline);

    expect(result.passed).toBe(true);
    expect(result.staleEntries).toEqual([baseline[0]]);
    expect(result.prunedBaseline).toEqual([baseline[1]]);
  });

  it('fails when baseline entries lack reason or reviewed_by metadata', () => {
    const finding = makeFinding();
    const invalid = makeBaselineEntry(finding, {
      reason: '   ',
      reviewed_by: '',
    });

    const result = evaluateQualityGate([finding], [invalid]);

    expect(result.passed).toBe(false);
    expect(result.invalidBaselineEntries).toEqual([invalid]);
  });
});

describe('formatCiAnnotations', () => {
  it('emits GitHub Actions ::error annotations only for changed files since merge-base', () => {
    const changedFinding = makeFinding({
      file: 'apps/backend/src/changed.ts',
      line: 42,
      column: 5,
    });
    const unchangedFinding = makeFinding({
      file: 'apps/backend/src/unchanged.ts',
      line: 12,
    });

    const annotations = formatCiAnnotations(
      [changedFinding, unchangedFinding],
      new Set(['apps/backend/src/changed.ts'])
    );

    expect(annotations).toEqual([
      "::error file=apps/backend/src/changed.ts,line=42,col=5::[complexity/complexity] Function 'Example' has a complexity of 18. Maximum allowed is 15.",
    ]);
  });
});

describe('runQualityGate', () => {
  it('prunes stale baseline entries on disk during check and returns exitCode 0', async () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'qg-prune-'));
    try {
      const baselinePath = path.join(dir, '.quality-baseline.json');
      const resolved = makeFinding({ file: 'apps/web/src/Old.tsx' });
      writeFileSync(
        baselinePath,
        JSON.stringify([makeBaselineEntry(resolved)], null, 2)
      );

      const result = await runQualityGate({
        mode: 'check',
        repoRoot: dir,
        baselinePath,
        collectors: async () => [],
      });

      expect(result.exitCode).toBe(0);
      expect(result.evaluation.staleEntries).toHaveLength(1);
      const updated = JSON.parse(readFileSync(baselinePath, 'utf8'));
      expect(updated).toEqual([]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('returns exitCode 1 when new findings are present in check mode', async () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'qg-fail-'));
    try {
      const baselinePath = path.join(dir, '.quality-baseline.json');
      writeFileSync(baselinePath, '[]');
      const newFinding = makeFinding();

      const result = await runQualityGate({
        mode: 'check',
        repoRoot: dir,
        baselinePath,
        ci: true,
        changedFiles: new Set([newFinding.file]),
        collectors: async () => [newFinding],
      });

      expect(result.exitCode).toBe(1);
      expect(result.annotations).toHaveLength(1);
      expect(result.annotations[0]).toContain(
        `::error file=${newFinding.file},line=${newFinding.line}`
      );
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('requires non-empty reason and reviewed_by in baseline mode', async () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'qg-baseline-req-'));
    try {
      const baselinePath = path.join(dir, '.quality-baseline.json');
      writeFileSync(baselinePath, '[]');

      const missingMeta = await runQualityGate({
        mode: 'baseline',
        repoRoot: dir,
        baselinePath,
        reason: '',
        reviewedBy: 'alice',
        collectors: async () => [makeFinding()],
      });

      expect(missingMeta.exitCode).toBe(1);

      const withMeta = await runQualityGate({
        mode: 'baseline',
        repoRoot: dir,
        baselinePath,
        reason: 'Track legacy complexity',
        reviewedBy: 'alice',
        collectors: async () => [makeFinding()],
      });

      expect(withMeta.exitCode).toBe(0);
      const saved = JSON.parse(
        readFileSync(baselinePath, 'utf8')
      ) as BaselineEntry[];
      expect(saved).toHaveLength(1);
      expect(saved[0]?.reason).toBe('Track legacy complexity');
      expect(saved[0]?.reviewed_by).toBe('alice');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
