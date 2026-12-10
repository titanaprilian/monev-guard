import { useCallback, useEffect, useState } from 'react';
import type { LogRotationEntry } from '@repo/contracts';
import { api } from '@/lib/api';

export type LogRotationState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; entries: LogRotationEntry[] };

const LOAD_ERROR = 'Failed to load log rotation queue.';

function isEntriesEnvelope(
  payload: unknown
): payload is { data: LogRotationEntry[] } {
  return (
    payload !== null &&
    typeof payload === 'object' &&
    'data' in payload &&
    Array.isArray((payload as { data: unknown }).data)
  );
}

export function useLogRotationEntries() {
  const [state, setState] = useState<LogRotationState>({ status: 'loading' });

  const reload = useCallback(async () => {
    setState({ status: 'loading' });
    try {
      const res = await api['log-rotations'].get();
      if (res.error || !isEntriesEnvelope(res.data)) {
        setState({ status: 'error', message: LOAD_ERROR });
        return;
      }
      setState({ status: 'ready', entries: res.data.data });
    } catch (err: unknown) {
      setState({
        status: 'error',
        message: err instanceof Error && err.message ? err.message : LOAD_ERROR,
      });
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { state, reload };
}
