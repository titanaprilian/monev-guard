import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  GuardConfig,
  LogRotationEntry,
  MagangHubAttendance,
} from '@repo/contracts';
import { api } from '@/lib/api';
import { extractApiErrorMessage, isDataEnvelope } from '@/lib/api-error';

export type SourceState<T> =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; data: T };

export interface DashboardSummary {
  guard: SourceState<GuardConfig>;
  queue: SourceState<LogRotationEntry[]>;
  month: SourceState<MagangHubAttendance[]>;
}

const GUARD_ERROR = 'Failed to load guard settings.';
const QUEUE_ERROR = 'Failed to load the logbook queue.';
const MONTH_ERROR = 'Failed to load this month’s attendance.';

function jakartaToday(): string {
  return new Date().toLocaleDateString('en-CA', {
    timeZone: 'Asia/Jakarta',
  });
}

function currentMonthRange(): { startDate: string; endDate: string } {
  const today = jakartaToday();
  const year = today.slice(0, 4);
  const month = today.slice(5, 7);
  const lastDay = new Date(
    Date.UTC(Number(year), Number(month), 0)
  ).getUTCDate();
  return {
    startDate: `${year}-${month}-01`,
    endDate: `${year}-${month}-${String(lastDay).padStart(2, '0')}`,
  };
}

type Settled = PromiseSettledResult<{ data: unknown; error: unknown }>;

function toSourceState<T>(settled: Settled, fallback: string): SourceState<T> {
  if (settled.status === 'rejected') {
    return {
      status: 'error',
      message: extractApiErrorMessage(settled.reason, fallback),
    };
  }
  if (settled.value.error || !isDataEnvelope<T>(settled.value.data)) {
    return {
      status: 'error',
      message: extractApiErrorMessage(settled.value.error, fallback),
    };
  }
  return { status: 'ready', data: settled.value.data.data };
}

export function useDashboardSummary() {
  const [summary, setSummary] = useState<DashboardSummary>({
    guard: { status: 'loading' },
    queue: { status: 'loading' },
    month: { status: 'loading' },
  });
  const requestId = useRef(0);

  const refresh = useCallback(async () => {
    const request = ++requestId.current;
    setSummary({
      guard: { status: 'loading' },
      queue: { status: 'loading' },
      month: { status: 'loading' },
    });
    const range = currentMonthRange();
    const [guard, queue, month] = await Promise.allSettled([
      api.guard.get(),
      api['log-rotations'].get(),
      api.attendances.get({ $query: range }),
    ]);
    if (request !== requestId.current) return;
    setSummary({
      guard: toSourceState<GuardConfig>(guard, GUARD_ERROR),
      queue: toSourceState<LogRotationEntry[]>(queue, QUEUE_ERROR),
      month: toSourceState<MagangHubAttendance[]>(month, MONTH_ERROR),
    });
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return { summary, refresh };
}
