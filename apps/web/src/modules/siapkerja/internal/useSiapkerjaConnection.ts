import { useCallback, useEffect, useState } from 'react';
import type {
  ConnectSiapkerjaInput,
  SiapkerjaConnectionStatus,
} from '@repo/contracts';
import { api } from '@/lib/api';
import { extractApiErrorMessage } from '@/lib/api-error';

export type SiapkerjaConnectionState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; connection: SiapkerjaConnectionStatus };

const LOAD_ERROR = 'Failed to load the SiapKerja connection.';
const CONNECT_ERROR = 'Failed to connect SiapKerja.';

function isStatusEnvelope(
  payload: unknown
): payload is { data: SiapkerjaConnectionStatus } {
  if (payload === null || typeof payload !== 'object' || !('data' in payload)) {
    return false;
  }
  return typeof payload.data === 'object' && payload.data !== null;
}

export function useSiapkerjaConnection(isAuthenticated: boolean) {
  const [state, setState] = useState<SiapkerjaConnectionState>({
    status: 'loading',
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    setState({ status: 'loading' });
    try {
      const res = await api.siapkerja.connection.get();
      if (res.error || !isStatusEnvelope(res.data)) {
        setState({ status: 'error', message: LOAD_ERROR });
        return;
      }
      setState({ status: 'ready', connection: res.data.data });
    } catch (err: unknown) {
      setState({
        status: 'error',
        message: extractApiErrorMessage(err, LOAD_ERROR),
      });
    }
  }, []);

  useEffect(() => {
    if (!isAuthenticated) {
      return;
    }
    void reload();
  }, [isAuthenticated, reload]);

  const connect = useCallback(async (input: ConnectSiapkerjaInput) => {
    setIsSubmitting(true);
    setSubmitError(null);
    try {
      const res = await api.siapkerja.connection.post(input);
      if (res.error || !isStatusEnvelope(res.data)) {
        setSubmitError(extractApiErrorMessage(res.error, CONNECT_ERROR));
        return false;
      }
      setState({ status: 'ready', connection: res.data.data });
      return true;
    } catch (err: unknown) {
      setSubmitError(
        err instanceof Error && err.message ? err.message : CONNECT_ERROR
      );
      return false;
    } finally {
      setIsSubmitting(false);
    }
  }, []);

  return { state, isSubmitting, submitError, connect, reload };
}
