import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  MagangHubAttendance,
  TodayAttendanceStatus,
} from '@repo/contracts';
import { api } from '@/lib/api';
import { extractApiErrorMessage, isDataEnvelope } from '@/lib/api-error';

type RemoteState<T> =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; data: T };

const TODAY_ERROR = 'Could not load today’s attendance.';
const RANGE_ERROR = 'Could not load attendance history.';

type RequestCounter = { current: number };
type RemoteStateSetter<T> = (state: RemoteState<T>) => void;
type ApiResponse = { data: unknown; error: unknown };

interface AttendanceRange {
  startDate: string;
  endDate: string;
}

interface AttendanceRangeSnapshot {
  range: AttendanceRange;
  state: RemoteState<MagangHubAttendance[]>;
}

async function loadRemoteData<T>(input: {
  request: number;
  requestId: RequestCounter;
  setState: RemoteStateSetter<T>;
  errorMessage: string;
  load: () => Promise<ApiResponse>;
}): Promise<void> {
  const { request, requestId, setState, errorMessage, load } = input;
  try {
    const response = await load();
    if (request !== requestId.current) return;
    if (response.error || !isDataEnvelope<T>(response.data)) {
      setState({
        status: 'error',
        message: extractApiErrorMessage(response.error, errorMessage),
      });
      return;
    }
    setState({ status: 'ready', data: response.data.data });
  } catch (error: unknown) {
    if (request === requestId.current) {
      setState({
        status: 'error',
        message: extractApiErrorMessage(error, errorMessage),
      });
    }
  }
}

export function useTodayAttendance() {
  const [state, setState] = useState<RemoteState<TodayAttendanceStatus>>({
    status: 'loading',
  });
  const requestId = useRef(0);

  const refresh = useCallback(async () => {
    const request = ++requestId.current;
    setState({ status: 'loading' });
    await loadRemoteData<TodayAttendanceStatus>({
      request,
      requestId,
      setState,
      errorMessage: TODAY_ERROR,
      load: () => api.attendances.today.get(),
    });
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return { state, refresh };
}

export function useAttendanceRange(
  startDate: string,
  endDate: string,
  enabled = true
) {
  const range = { startDate, endDate };
  const [result, setResult] = useState<AttendanceRangeSnapshot>(() => ({
    range,
    state: { status: 'loading' },
  }));
  const requestId = useRef(0);
  const state: RemoteState<MagangHubAttendance[]> =
    result.range.startDate === startDate && result.range.endDate === endDate
      ? result.state
      : { status: 'loading' };

  const refresh = useCallback(async () => {
    if (!enabled) return;
    const request = ++requestId.current;
    setResult({
      range: { startDate, endDate },
      state: { status: 'loading' },
    });
    await loadRemoteData<MagangHubAttendance[]>({
      request,
      requestId,
      setState: (nextState) =>
        setResult({ range: { startDate, endDate }, state: nextState }),
      errorMessage: RANGE_ERROR,
      load: () => api.attendances.get({ $query: { startDate, endDate } }),
    });
  }, [enabled, endDate, startDate]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return { state, refresh };
}
