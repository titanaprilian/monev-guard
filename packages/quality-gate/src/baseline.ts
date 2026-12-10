import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import type { BaselineEntry, QualityFinding } from './types.js';

export function hasValidMetadata(entry: BaselineEntry): boolean {
  return (
    typeof entry.reason === 'string' &&
    entry.reason.trim().length > 0 &&
    typeof entry.reviewed_by === 'string' &&
    entry.reviewed_by.trim().length > 0
  );
}

export function readBaseline(baselinePath: string): BaselineEntry[] {
  if (!existsSync(baselinePath)) {
    return [];
  }

  const raw = readFileSync(baselinePath, 'utf8').trim();
  if (!raw) {
    return [];
  }

  const parsed: unknown = JSON.parse(raw);
  if (!Array.isArray(parsed)) {
    throw new Error(
      `Invalid baseline file at ${baselinePath}: expected a JSON array.`
    );
  }

  return parsed as BaselineEntry[];
}

export function writeBaseline(
  baselinePath: string,
  entries: BaselineEntry[]
): void {
  const sorted = [...entries].sort((a, b) =>
    `${a.tool}:${a.file}:${a.fingerprint}`.localeCompare(
      `${b.tool}:${b.file}:${b.fingerprint}`
    )
  );
  writeFileSync(baselinePath, `${JSON.stringify(sorted, null, 2)}\n`, 'utf8');
}

export function buildNextBaseline(
  findings: QualityFinding[],
  existingBaseline: BaselineEntry[],
  reason: string,
  reviewedBy: string,
  now: string = new Date().toISOString()
): { entries: BaselineEntry[]; prunedCount: number; addedCount: number } {
  const existingByFingerprint = new Map(
    existingBaseline.map((entry) => [entry.fingerprint, entry])
  );
  const currentFingerprints = new Set(findings.map((f) => f.fingerprint));
  const seen = new Set<string>();
  const entries: BaselineEntry[] = [];
  let addedCount = 0;

  for (const finding of findings) {
    if (seen.has(finding.fingerprint)) {
      continue;
    }
    seen.add(finding.fingerprint);

    const existing = existingByFingerprint.get(finding.fingerprint);
    if (existing) {
      entries.push(existing);
      continue;
    }

    addedCount += 1;
    entries.push({
      fingerprint: finding.fingerprint,
      tool: finding.tool,
      rule: finding.rule,
      file: finding.file,
      message: finding.message,
      reason: reason.trim(),
      reviewed_by: reviewedBy.trim(),
      created_at: now,
    });
  }

  const prunedCount = existingBaseline.filter(
    (entry) => !currentFingerprints.has(entry.fingerprint)
  ).length;

  return { entries, prunedCount, addedCount };
}
