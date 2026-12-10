export type QualityTool = 'complexity' | 'jscpd' | 'knip' | 'symlink';

export type QualityGateMode = 'report' | 'check' | 'baseline';

export interface QualityFinding {
  fingerprint: string;
  tool: QualityTool;
  rule: string;
  file: string;
  line: number;
  column?: number;
  message: string;
  severity: 'error';
}

export interface BaselineEntry {
  fingerprint: string;
  tool: QualityTool;
  rule: string;
  file: string;
  message: string;
  reason: string;
  reviewed_by: string;
  created_at?: string;
}

export interface GateEvaluation {
  passed: boolean;
  newFindings: QualityFinding[];
  baselinedFindings: QualityFinding[];
  staleEntries: BaselineEntry[];
  prunedBaseline: BaselineEntry[];
  invalidBaselineEntries: BaselineEntry[];
}

export interface QualityGateResult {
  mode: QualityGateMode;
  exitCode: number;
  findings: QualityFinding[];
  evaluation: GateEvaluation;
  annotations: string[];
  prunedCount: number;
  errorMessage?: string;
}
