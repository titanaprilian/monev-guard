import { useCallback, useEffect, useRef, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import type {
  ClockInDryRunResult,
  ClockInExecutionResult,
  ClockInLogEntry,
} from '@repo/contracts';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/api';
import { extractApiErrorMessage, isDataEnvelope } from '@/lib/api-error';
import { ClockInExecutionHistory } from './ClockInExecutionHistory';
import { ClockInPreview } from './ClockInPreview';

type RemoteState<T> =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; data: T };

type ActionState =
  | { status: 'idle' }
  | { status: 'submitting' }
  | { status: 'complete'; result: ClockInExecutionResult }
  | { status: 'error'; message: string };

const PREVIEW_ERROR = 'Could not load the live clock-in preview.';
const LOGS_ERROR = 'Could not load recent execution logs.';
const SUBMIT_ERROR = 'Clock-in could not be submitted. Try again.';

function executionMessage(result: ClockInExecutionResult): string {
  switch (result.outcome) {
    case 'succeeded':
      return 'Attendance and daily log submitted successfully.';
    case 'skipped':
      return result.log.reason === 'already_clocked_in'
        ? 'Monev already has attendance for today. The queue entry was left unused.'
        : `Clock-in skipped (${result.log.reason ?? 'guarded'}). The queue entry was left unused.`;
    case 'failed':
      return 'Monev could not accept the submission. The queue entry was left unused.';
    default: {
      const exhaustive: never = result.outcome;
      return exhaustive;
    }
  }
}

function executionTone(result: ClockInExecutionResult): string {
  if (result.outcome === 'succeeded') return 'text-[var(--success)]';
  if (result.outcome === 'failed') return 'text-[var(--error)]';
  return 'text-[var(--warning)]';
}

function PreviewLoading() {
  return (
    <div
      role="status"
      aria-busy="true"
      className="space-y-3 rounded border border-c bg-card p-5"
    >
      <div className="h-4 w-40 animate-pulse rounded bg-[var(--hover)]" />
      <div className="h-16 animate-pulse rounded bg-[var(--panel)]" />
      <span className="sr-only">Loading live clock-in preview...</span>
    </div>
  );
}

export function ClockInView() {
  const [preview, setPreview] = useState<RemoteState<ClockInDryRunResult>>({
    status: 'loading',
  });
  const [logs, setLogs] = useState<RemoteState<ClockInLogEntry[]>>({
    status: 'loading',
  });
  const [selectedEntryId, setSelectedEntryId] = useState('');
  const [action, setAction] = useState<ActionState>({ status: 'idle' });
  const previewRequest = useRef(0);
  const logsRequest = useRef(0);

  const loadPreview = useCallback(async (entryId?: string) => {
    const requestId = ++previewRequest.current;
    setPreview({ status: 'loading' });
    try {
      const response = await api['clock-in']['dry-run'].post(
        entryId ? { logRotationEntryId: entryId } : {}
      );
      if (requestId !== previewRequest.current) return;
      if (
        response.error ||
        !isDataEnvelope<ClockInDryRunResult>(response.data)
      ) {
        setPreview({
          status: 'error',
          message: extractApiErrorMessage(response.error, PREVIEW_ERROR),
        });
        return;
      }
      setPreview({ status: 'ready', data: response.data.data });
      setSelectedEntryId(response.data.data.selectedEntryId ?? '');
    } catch (error: unknown) {
      if (requestId === previewRequest.current) {
        setPreview({
          status: 'error',
          message: extractApiErrorMessage(error, PREVIEW_ERROR),
        });
      }
    }
  }, []);

  const loadLogs = useCallback(async () => {
    const requestId = ++logsRequest.current;
    setLogs({ status: 'loading' });
    try {
      const response = await api['clock-in'].logs.get();
      if (requestId !== logsRequest.current) return;
      if (response.error || !isDataEnvelope<ClockInLogEntry[]>(response.data)) {
        setLogs({
          status: 'error',
          message: extractApiErrorMessage(response.error, LOGS_ERROR),
        });
        return;
      }
      setLogs({ status: 'ready', data: response.data.data });
    } catch (error: unknown) {
      if (requestId === logsRequest.current) {
        setLogs({
          status: 'error',
          message: extractApiErrorMessage(error, LOGS_ERROR),
        });
      }
    }
  }, []);

  const refresh = useCallback(() => {
    void loadPreview(selectedEntryId || undefined);
    void loadLogs();
  }, [loadLogs, loadPreview, selectedEntryId]);

  useEffect(() => {
    void loadPreview();
    void loadLogs();
  }, [loadLogs, loadPreview]);

  const submit = useCallback(
    async (force: boolean) => {
      setAction({ status: 'submitting' });
      try {
        const response = await api['clock-in'].post({
          force,
          ...(selectedEntryId ? { logRotationEntryId: selectedEntryId } : {}),
        });
        if (
          response.error ||
          !isDataEnvelope<ClockInExecutionResult>(response.data)
        ) {
          setAction({
            status: 'error',
            message: extractApiErrorMessage(response.error, SUBMIT_ERROR),
          });
          return;
        }
        setAction({ status: 'complete', result: response.data.data });
        await Promise.all([loadPreview(), loadLogs()]);
      } catch (error: unknown) {
        setAction({
          status: 'error',
          message: extractApiErrorMessage(error, SUBMIT_ERROR),
        });
      }
    },
    [loadLogs, loadPreview, selectedEntryId]
  );

  const currentPreview = preview.status === 'ready' ? preview.data : null;
  const isSubmitting = action.status === 'submitting';

  return (
    <div className="max-w-5xl space-y-5">
      <header className="flex flex-col justify-between gap-3 border-b-2 border-c pb-3 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-lg font-semibold text-fg">
            Fill the report today
          </h1>
          <p className="text-xs text-muted">
            Review today’s attendance and daily log before sending them to
            Monev.
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={refresh}
          disabled={preview.status === 'loading' || isSubmitting}
          aria-busy={preview.status === 'loading'}
        >
          <RefreshCw
            aria-hidden="true"
            className={
              preview.status === 'loading' ? 'animate-spin' : undefined
            }
          />
          Refresh preview
        </Button>
      </header>

      {preview.status === 'loading' && <PreviewLoading />}
      {preview.status === 'error' && (
        <div role="alert" className="rounded border border-c bg-card p-4">
          <p className="text-sm text-[var(--error)]">{preview.message}</p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={refresh}
            className="mt-3"
          >
            Retry preview
          </Button>
        </div>
      )}
      {currentPreview && (
        <ClockInPreview
          preview={currentPreview}
          isSubmitting={isSubmitting}
          onSelectEntry={(entryId) => {
            setAction({ status: 'idle' });
            void loadPreview(entryId);
          }}
          onSubmit={(force) => void submit(force)}
        />
      )}

      {action.status === 'complete' && (
        <p
          role="status"
          className={`rounded border border-c bg-card px-4 py-3 text-sm ${executionTone(action.result)}`}
        >
          {executionMessage(action.result)}
        </p>
      )}
      {action.status === 'error' && (
        <p
          role="alert"
          className="rounded border border-c bg-card px-4 py-3 text-sm text-[var(--error)]"
        >
          {action.message}
        </p>
      )}

      <ClockInExecutionHistory state={logs} onRefresh={() => void loadLogs()} />
    </div>
  );
}
