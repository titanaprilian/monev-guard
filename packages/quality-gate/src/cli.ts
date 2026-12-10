import path from 'node:path';
import { collectAllFindings } from './collectors.js';
import { runQualityGate } from './runner.js';
import type { QualityGateMode, QualityGateResult } from './types.js';

interface ParsedArgs {
  mode: QualityGateMode;
  json: boolean;
  ci: boolean;
  reason?: string;
  reviewedBy?: string;
}

function parseCliArgs(argv: string[]): ParsedArgs {
  const [command = 'check', ...rest] = argv;
  if (command !== 'report' && command !== 'check' && command !== 'baseline') {
    throw new Error(
      `Unknown command '${command}'. Expected one of: report, check, baseline.`
    );
  }

  let json = false;
  let ci = process.env.CI === 'true';
  let reason = process.env.QUALITY_BASELINE_REASON;
  let reviewedBy = process.env.QUALITY_BASELINE_REVIEWED_BY;

  for (let i = 0; i < rest.length; i += 1) {
    const arg = rest[i];
    if (arg === '--json') {
      json = true;
    } else if (arg === '--ci') {
      ci = true;
    } else if (arg === '--reason') {
      reason = rest[++i];
    } else if (arg === '--reviewed-by') {
      reviewedBy = rest[++i];
    }
  }

  return { mode: command, json, ci, reason, reviewedBy };
}

function printHumanResult(result: QualityGateResult): void {
  const { evaluation, findings, annotations, prunedCount, errorMessage } =
    result;

  if (errorMessage) {
    console.error(`Error: ${errorMessage}`);
  }

  console.log(
    `[quality-gate:${result.mode}] total=${findings.length} new=${evaluation.newFindings.length} baselined=${evaluation.baselinedFindings.length} stale=${evaluation.staleEntries.length} pruned=${prunedCount}`
  );

  for (const finding of evaluation.newFindings) {
    console.error(
      `  NEW [${finding.tool}/${finding.rule}] ${finding.file}:${finding.line} - ${finding.message} (${finding.fingerprint})`
    );
  }

  for (const entry of evaluation.invalidBaselineEntries) {
    console.error(
      `  INVALID BASELINE [${entry.fingerprint}] ${entry.file}: missing reason or reviewed_by`
    );
  }

  for (const annotation of annotations) {
    console.log(annotation);
  }
}

async function main(): Promise<void> {
  const parsed = parseCliArgs(process.argv.slice(2));
  const repoRoot = path.resolve(import.meta.dirname, '../../..');

  const result = await runQualityGate({
    mode: parsed.mode,
    repoRoot,
    ci: parsed.ci,
    reason: parsed.reason,
    reviewedBy: parsed.reviewedBy,
    collectors: collectAllFindings,
  });

  if (parsed.json) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    printHumanResult(result);
  }

  process.exit(result.exitCode);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
