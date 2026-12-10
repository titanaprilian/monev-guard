import path from 'node:path';
import {
  formatCiAnnotations,
  getChangedFilesSinceMergeBase,
} from './annotations.js';
import { buildNextBaseline, readBaseline, writeBaseline } from './baseline.js';
import { evaluateQualityGate } from './evaluator.js';
import type {
  QualityGateMode,
  QualityGateResult,
  QualityFinding,
} from './types.js';

export interface RunQualityGateOptions {
  mode: QualityGateMode;
  repoRoot: string;
  baselinePath?: string;
  ci?: boolean;
  changedFiles?: Set<string>;
  reason?: string;
  reviewedBy?: string;
  pruneOnCheck?: boolean;
  collectors: (repoRoot: string) => Promise<QualityFinding[]>;
}

function handleBaselineMode(
  options: RunQualityGateOptions,
  baselinePath: string,
  findings: QualityFinding[],
  existingBaseline: ReturnType<typeof readBaseline>
): QualityGateResult {
  const reason = (options.reason ?? '').trim();
  const reviewedBy = (options.reviewedBy ?? '').trim();

  if (!reason || !reviewedBy) {
    return {
      mode: 'baseline',
      exitCode: 1,
      findings,
      evaluation: evaluateQualityGate(findings, existingBaseline),
      annotations: [],
      prunedCount: 0,
      errorMessage:
        'Baseline updates require non-empty --reason and --reviewed-by metadata.',
    };
  }

  const next = buildNextBaseline(
    findings,
    existingBaseline,
    reason,
    reviewedBy
  );
  writeBaseline(baselinePath, next.entries);

  return {
    mode: 'baseline',
    exitCode: 0,
    findings,
    evaluation: evaluateQualityGate(findings, next.entries),
    annotations: [],
    prunedCount: next.prunedCount,
  };
}

export async function runQualityGate(
  options: RunQualityGateOptions
): Promise<QualityGateResult> {
  const baselinePath =
    options.baselinePath ??
    path.join(options.repoRoot, '.quality-baseline.json');

  const findings = await options.collectors(options.repoRoot);
  const existingBaseline = readBaseline(baselinePath);

  if (options.mode === 'baseline') {
    return handleBaselineMode(
      options,
      baselinePath,
      findings,
      existingBaseline
    );
  }

  const evaluation = evaluateQualityGate(findings, existingBaseline);
  let prunedCount = 0;

  if (
    options.mode === 'check' &&
    options.pruneOnCheck !== false &&
    evaluation.staleEntries.length > 0
  ) {
    writeBaseline(baselinePath, evaluation.prunedBaseline);
    prunedCount = evaluation.staleEntries.length;
  }

  const isCi = options.ci ?? process.env.CI === 'true';
  const changedFiles = isCi
    ? (options.changedFiles ?? getChangedFilesSinceMergeBase(options.repoRoot))
    : new Set<string>();
  const annotations = isCi
    ? formatCiAnnotations(evaluation.newFindings, changedFiles)
    : [];

  const exitCode = options.mode === 'check' && !evaluation.passed ? 1 : 0;

  return {
    mode: options.mode,
    exitCode,
    findings,
    evaluation,
    annotations,
    prunedCount,
  };
}
