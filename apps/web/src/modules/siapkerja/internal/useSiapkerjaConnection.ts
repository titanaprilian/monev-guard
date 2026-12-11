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

type SiapkerjaPendingAction =
  'connect' | 'verify' | 'update' | 'disconnect' | null;

const LOAD_ERROR = 'Failed to load the SiapKerja connection.';
const CONNECT_ERROR = 'Failed to connect SiapKerja.';
const VERIFY_ERROR = 'Failed to re-verify SiapKerja.';
const UPDATE_ERROR = 'Failed to update SiapKerja credentials.';
const DISCONNECT_ERROR = 'Failed to disconnect SiapKerja.';

function isStatusEnvelope(
  payload: unknown
): payload is { data: SiapkerjaConnectionStatus } {
  if (payload === null || typeof payload !== 'object' || !('data' in payload)) {
    return false;
  }
  return typeof payload.data === 'object' && payload.data !== null;
}

function thrownMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}

export function useSiapkerjaConnection(isAuthenticated: boolean) {
  const [state, setState] = useState<SiapkerjaConnectionState>({
    status: 'loading',
  });
  const [pendingAction, setPendingAction] =
    useState<SiapkerjaPendingAction>(null);
  const [connectError, setConnectError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [updateError, setUpdateError] = useState<string | null>(null);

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
    setPendingAction('connect');
    setConnectError(null);
    try {
      const res = await api.siapkerja.connection.post(input);
      if (res.error || !isStatusEnvelope(res.data)) {
        setConnectError(extractApiErrorMessage(res.error, CONNECT_ERROR));
        return false;
      }
      setState({ status: 'ready', connection: res.data.data });
      return true;
    } catch (err: unknown) {
      setConnectError(thrownMessage(err, CONNECT_ERROR));
      return false;
    } finally {
      setPendingAction(null);
    }
  }, []);

  const updateCredentials = useCallback(
    async (input: ConnectSiapkerjaInput) => {
      setPendingAction('update');
      setUpdateError(null);
      try {
        const res = await api.siapkerja.connection.put(input);
        if (res.error || !isStatusEnvelope(res.data)) {
          setUpdateError(extractApiErrorMessage(res.error, UPDATE_ERROR));
          return false;
        }
        setState({ status: 'ready', connection: res.data.data });
        return true;
      } catch (err: unknown) {
        setUpdateError(thrownMessage(err, UPDATE_ERROR));
        return false;
      } finally {
        setPendingAction(null);
      }
    },
    []
  );

  const verify = useCallback(async () => {
    setPendingAction('verify');
    setActionError(null);
    try {
      const res = await api.siapkerja.verify.post();
      if (res.error || !isStatusEnvelope(res.data)) {
        setActionError(extractApiErrorMessage(res.error, VERIFY_ERROR));
        return;
      }
      setState({ status: 'ready', connection: res.data.data });
    } catch (err: unknown) {
      setActionError(thrownMessage(err, VERIFY_ERROR));
    } finally {
      setPendingAction(null);
    }
  }, []);

  const disconnect = useCallback(async () => {
    setPendingAction('disconnect');
    setActionError(null);
    try {
      const res = await api.siapkerja.delete();
      if (res.error || !isStatusEnvelope(res.data)) {
        setActionError(extractApiErrorMessage(res.error, DISCONNECT_ERROR));
        return false;
      }
      setState({ status: 'ready', connection: res.data.data });
      return true;
    } catch (err: unknown) {
      setActionError(thrownMessage(err, DISCONNECT_ERROR));
      return false;
    } finally {
      setPendingAction(null);
    }
  }, []);

  return {
    state,
    pendingAction,
    connectError,
    actionError,
    updateError,
    connect,
    updateCredentials,
    verify,
    disconnect,
    reload,
  };
}
