import { createHash } from 'node:crypto';
import type { QualityTool } from './types.js';

export interface FingerprintInput {
  tool: QualityTool;
  rule: string;
  file: string;
  identifier: string;
}

export function normalizeRepoPath(filePath: string): string {
  return filePath.replace(/\\/g, '/').replace(/^\.\//, '');
}

export function createFindingFingerprint(input: FingerprintInput): string {
  const payload = [
    input.tool,
    input.rule,
    normalizeRepoPath(input.file),
    input.identifier.trim(),
  ].join('\0');

  return createHash('sha256').update(payload).digest('hex').slice(0, 16);
}
