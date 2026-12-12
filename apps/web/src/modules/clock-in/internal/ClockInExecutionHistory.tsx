import type { ClockInLogEntry } from '@repo/contracts';
import { Button } from '@/components/ui/button';

type RemoteState<T> =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; data: T };

type ClockInExecutionHistoryProps = {
  state: RemoteState<ClockInLogEntry[]>;
  onRefresh: () => void;
};

function formatTimestamp(value: Date | string): string {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Jakarta',
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value));
}

function LogRow({ log }: { log: ClockInLogEntry }) {
  return (
    <li className="grid gap-1 px-4 py-3 sm:grid-cols-[1fr_auto] sm:items-center">
      <div>
        <p className="text-sm text-fg">
          <span className="font-medium">{log.outcome}</span>
          {log.reason ? ` · ${log.reason.replaceAll('_', ' ')}` : ''}
        </p>
        <p className="mt-1 text-xs mono tabular-nums text-muted">
          {log.date} · {log.mode} · {formatTimestamp(log.createdAt)}
        </p>
      </div>
      {log.monevAttendanceId && (
        <span className="text-xs mono tabular-nums text-muted">
          Attendance {log.monevAttendanceId}
        </span>
      )}
    </li>
  );
}

function LogContents({ state, onRefresh }: ClockInExecutionHistoryProps) {
  if (state.status === 'loading') {
    return (
      <p role="status" className="px-4 py-5 text-xs mono text-muted">
        Loading execution history...
      </p>
    );
  }
  if (state.status === 'error') {
    return (
      <div role="alert" className="px-4 py-4 text-sm text-[var(--error)]">
        {state.message}{' '}
        <button
          type="button"
          className="text-primary underline underline-offset-4"
          onClick={onRefresh}
        >
          Retry
        </button>
      </div>
    );
  }
  if (state.data.length === 0) {
    return (
      <p className="px-4 py-5 text-sm text-muted">
        No clock-in attempts have been recorded yet.
      </p>
    );
  }
  return (
    <ul className="divide-y divide-[var(--border)]">
      {state.data.map((log) => (
        <LogRow key={log.id} log={log} />
      ))}
    </ul>
  );
}

export function ClockInExecutionHistory(props: ClockInExecutionHistoryProps) {
  return (
    <section
      aria-labelledby="clock-in-history-heading"
      className="rounded border border-c bg-card"
    >
      <div className="flex items-center justify-between gap-3 border-b border-c px-4 py-3">
        <div>
          <h2
            id="clock-in-history-heading"
            className="text-sm font-medium text-fg"
          >
            Recent execution logs
          </h2>
          <p className="mt-1 text-xs text-muted">
            A record of today’s manual submissions, automatic runs, and guard
            skips.
          </p>
        </div>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={props.onRefresh}
          disabled={props.state.status === 'loading'}
        >
          Refresh logs
        </Button>
      </div>
      <LogContents state={props.state} onRefresh={props.onRefresh} />
    </section>
  );
}
