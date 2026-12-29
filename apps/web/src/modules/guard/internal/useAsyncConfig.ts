import { useCallback, useEffect, useState } from 'react';
import {
  errorMessage,
  extractApiErrorMessage,
  isDataEnvelope,
} from '@/lib/api-error';

export type AsyncConfigState<T> =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; config: T };

type ApiResult<T> = { data: unknown; error: unknown } & {
  __phantom?: T;
};

export interface AsyncConfigOptions<T, TInput> {
  load: () => Promise<ApiResult<T>>;
  persist: (input: TInput) => Promise<ApiResult<T>>;
  loadError: string;
  saveError: string;
  onLoaded?: (config: T) => void;
}

export function useAsyncConfig<T, TInput>(
  options: AsyncConfigOptions<T, TInput>
) {
  const { load, persist, loadError, saveError, onLoaded } = options;
  const [state, setState] = useState<AsyncConfigState<T>>({
    status: 'loading',
  });
  const [isSaving, setIsSaving] = useState(false);
  const [saveErrorText, setSaveErrorText] = useState<string | null>(null);

  const setConfig = useCallback((config: T) => {
    setState({ status: 'ready', config });
  }, []);

  const reload = useCallback(async () => {
    setState({ status: 'loading' });
    try {
      const res = await load();
      if (res.error || !isDataEnvelope<T>(res.data)) {
        setState({ status: 'error', message: loadError });
        return;
      }
      setState({ status: 'ready', config: res.data.data });
      onLoaded?.(res.data.data);
    } catch (err: unknown) {
      setState({
        status: 'error',
        message: extractApiErrorMessage(err, loadError),
      });
    }
  }, [load, loadError, onLoaded]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const save = useCallback(
    async (input: TInput): Promise<T | null> => {
      setIsSaving(true);
      setSaveErrorText(null);
      try {
        const res = await persist(input);
        if (res.error || !isDataEnvelope<T>(res.data)) {
          setSaveErrorText(extractApiErrorMessage(res.error, saveError));
          return null;
        }
        setState({ status: 'ready', config: res.data.data });
        return res.data.data;
      } catch (err: unknown) {
        setSaveErrorText(errorMessage(err, saveError));
        return null;
      } finally {
        setIsSaving(false);
      }
    },
    [persist, saveError]
  );

  return {
    state,
    setConfig,
    reload,
    save,
    isSaving,
    saveError: saveErrorText,
    setSaveError: setSaveErrorText,
  };
}
