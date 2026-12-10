export function extractApiErrorMessage(err: unknown, fallback: string): string {
  if (typeof err === 'object' && err !== null) {
    const record = err as Record<string, unknown>;
    const nestedValue = record.value as Record<string, unknown> | undefined;
    const nestedError =
      (nestedValue?.error as Record<string, unknown> | undefined) ??
      (record.error as Record<string, unknown> | undefined);
    if (typeof nestedError?.message === 'string' && nestedError.message) {
      return nestedError.message;
    }
    if (typeof record.message === 'string' && record.message) {
      return record.message;
    }
  }
  return fallback;
}
