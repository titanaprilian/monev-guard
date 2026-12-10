import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import type { LogRotationEntry } from '@repo/contracts';
import { api } from '@/lib/api';
import { extractApiErrorMessage } from '@/lib/api-error';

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

  const reorderQueued = useCallback(
    async (nextIds: string[]) => {
      if (state.status !== 'ready') return;
      const prevEntries = state.entries;
      const positionById = new Map(nextIds.map((id, i) => [id, i + 1]));
      const optimistic = prevEntries.map((entry) => {
        const nextPos = positionById.get(entry.id);
        return nextPos !== undefined ? { ...entry, position: nextPos } : entry;
      });
      setState({ status: 'ready', entries: optimistic });

      const fallback = 'Failed to reorder queue.';
      try {
        const res = await api['log-rotations'].reorder.patch({
          entryIds: nextIds,
        });
        if (!res || res.error) {
          setState({ status: 'ready', entries: prevEntries });
          toast.error(extractApiErrorMessage(res?.error, fallback));
          return;
        }
        if (isEntriesEnvelope(res.data)) {
          setState({ status: 'ready', entries: res.data.data });
        }
      } catch (err: unknown) {
        setState({ status: 'ready', entries: prevEntries });
        toast.error(
          err instanceof Error && err.message ? err.message : fallback
        );
      }
    },
    [state]
  );

  useEffect(() => {
    void reload();
  }, [reload]);

  return { state, reload, reorderQueued };
}
