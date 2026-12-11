import { useCallback, useEffect, useState } from 'react';
import type { GuardConfig, UpdateGuardConfigInput } from '@repo/contracts';
import { api } from '@/lib/api';
import {
  errorMessage,
  extractApiErrorMessage,
  isDataEnvelope,
} from '@/lib/api-error';

export type GuardConfigState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; config: GuardConfig };

const LOAD_ERROR = 'Failed to load guard settings.';
const SAVE_ERROR = 'Failed to save guard settings.';

export function useGuardConfig() {
  const [state, setState] = useState<GuardConfigState>({ status: 'loading' });
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    setState({ status: 'loading' });
    try {
      const res = await api.guard.get();
      if (res.error || !isDataEnvelope<GuardConfig>(res.data)) {
        setState({ status: 'error', message: LOAD_ERROR });
        return;
      }
      setState({ status: 'ready', config: res.data.data });
    } catch (err: unknown) {
      setState({
        status: 'error',
        message: extractApiErrorMessage(err, LOAD_ERROR),
      });
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  const save = useCallback(
    async (input: UpdateGuardConfigInput): Promise<GuardConfig | null> => {
      setIsSaving(true);
      setSaveError(null);
      try {
        const res = await api.guard.put(input);
        if (res.error || !isDataEnvelope<GuardConfig>(res.data)) {
          setSaveError(extractApiErrorMessage(res.error, SAVE_ERROR));
          return null;
        }
        setState({ status: 'ready', config: res.data.data });
        return res.data.data;
      } catch (err: unknown) {
        setSaveError(errorMessage(err, SAVE_ERROR));
        return null;
      } finally {
        setIsSaving(false);
      }
    },
    []
  );

  return { state, reload, save, isSaving, saveError };
}
