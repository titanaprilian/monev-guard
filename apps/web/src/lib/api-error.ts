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

export function isDataEnvelope<T>(payload: unknown): payload is { data: T } {
  if (payload === null || typeof payload !== 'object' || !('data' in payload)) {
    return false;
  }
  return typeof payload.data === 'object' && payload.data !== null;
}

export function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}
