import { hasValidMetadata } from './baseline.js';
import type { BaselineEntry, GateEvaluation, QualityFinding } from './types.js';

export function evaluateQualityGate(
  findings: QualityFinding[],
  baseline: BaselineEntry[]
): GateEvaluation {
  const baselineFingerprints = new Set(baseline.map((b) => b.fingerprint));
  const findingFingerprints = new Set(findings.map((f) => f.fingerprint));

  const newFindings: QualityFinding[] = [];
  const baselinedFindings: QualityFinding[] = [];

  for (const finding of findings) {
    if (baselineFingerprints.has(finding.fingerprint)) {
      baselinedFindings.push(finding);
    } else {
      newFindings.push(finding);
    }
  }

  const staleEntries: BaselineEntry[] = [];
  const prunedBaseline: BaselineEntry[] = [];

  for (const entry of baseline) {
    if (findingFingerprints.has(entry.fingerprint)) {
      prunedBaseline.push(entry);
    } else {
      staleEntries.push(entry);
    }
  }

  const invalidBaselineEntries = prunedBaseline.filter(
    (entry) => !hasValidMetadata(entry)
  );

  const passed =
    newFindings.length === 0 && invalidBaselineEntries.length === 0;

  return {
    passed,
    newFindings,
    baselinedFindings,
    staleEntries,
    prunedBaseline,
    invalidBaselineEntries,
  };
}
