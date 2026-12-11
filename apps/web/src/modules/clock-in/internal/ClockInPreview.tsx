import { Link } from '@tanstack/react-router';
import { ArrowUpRight } from 'lucide-react';
import type { ClockInDryRunResult } from '@repo/contracts';
import { Button } from '@/components/ui/button';

type ClockInPreviewProps = {
  preview: ClockInDryRunResult;
  isSubmitting: boolean;
  onSelectEntry: (entryId: string) => void;
  onSubmit: (force: boolean) => void;
};

function stateLabel(state: ClockInDryRunResult['state']): string {
  return state === 'ready' ? 'READY' : state.replaceAll('_', ' ').toUpperCase();
}

function stateTone(state: ClockInDryRunResult['state']): string {
  if (state === 'ready') return 'text-[var(--success)]';
  if (state === 'guarded') return 'text-[var(--warning)]';
  return 'text-muted';
}

function guardMessage(preview: ClockInDryRunResult): string {
  if (preview.guard.status === 'allowed') {
    return 'Guard checks passed. Today’s attendance can be submitted.';
  }
  if (preview.guard.reason === 'national_holiday') {
    return `Today is a national holiday${preview.guard.holiday ? `: ${preview.guard.holiday.name}` : ''}.`;
  }
  return 'Today is an off-day.';
}

function stateMessage(state: ClockInDryRunResult['state']): string {
  switch (state) {
    case 'ready':
    case 'guarded':
      return '';
    case 'already_clocked_in':
      return 'Attendance has already been submitted for today.';
    case 'unconfigured':
      return 'Connect your SiapKerja account to check today’s Monev status.';
    case 'location_missing':
      return 'Set a location and coordinates in Auto-Absen & Guard before submitting.';
    case 'queue_empty':
      return 'There are no unused log entries in your rotation queue.';
    default: {
      const exhaustive: never = state;
      return exhaustive;
    }
  }
}

function GuardAndLocation({ preview }: Pick<ClockInPreviewProps, 'preview'>) {
  return (
    <div className="rounded border border-c bg-card">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-c px-4 py-3">
        <div>
          <h2
            id="clock-in-preview-heading"
            className="text-sm font-medium text-fg"
          >
            Live dry-run preview
          </h2>
          <p className="mt-1 text-xs text-muted">
            Monev date{' '}
            <time className="mono tabular-nums text-fg">{preview.date}</time>
          </p>
        </div>
        <span className={`text-xs font-medium ${stateTone(preview.state)}`}>
          {stateLabel(preview.state)}
        </span>
      </div>

      <dl className="grid gap-4 p-4 sm:grid-cols-2">
        <div>
          <dt className="text-xs mono uppercase tracking-wide text-muted">
            Guard evaluation
          </dt>
          <dd className={`mt-1 text-sm ${stateTone(preview.state)}`}>
            {guardMessage(preview)}
          </dd>
          {stateMessage(preview.state) && (
            <dd className="mt-1 text-sm text-muted">
              {stateMessage(preview.state)}
            </dd>
          )}
        </div>
        <div>
          <dt className="text-xs mono uppercase tracking-wide text-muted">
            Resolved location
          </dt>
          <dd className="mt-1 text-sm text-fg">
            {preview.location.name ?? 'Not configured'}
          </dd>
          <dd className="mt-1 text-xs mono tabular-nums text-muted">
            {preview.location.latitude !== null &&
            preview.location.longitude !== null
              ? `${preview.location.latitude}, ${preview.location.longitude}`
              : 'Coordinates not configured'}
            {preview.location.fromProfile ? ' · from profile' : ''}
          </dd>
        </div>
      </dl>

      {preview.holidayWarning && (
        <p
          role="status"
          className="border-t border-c bg-[var(--panel)] px-4 py-3 text-sm text-[var(--warning)]"
        >
          {preview.holidayWarning}
        </p>
      )}
    </div>
  );
}

function QueuedEntry({
  preview,
  isSubmitting,
  onSelectEntry,
}: Pick<ClockInPreviewProps, 'preview' | 'isSubmitting' | 'onSelectEntry'>) {
  const selectedEntry = preview.queuedEntries.find(
    (entry) => entry.id === preview.selectedEntryId
  );
  const selectedIndex = preview.queuedEntries.findIndex(
    (entry) => entry.id === preview.selectedEntryId
  );

  return (
    <div className="rounded border border-c bg-card">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-c px-4 py-3">
        <div>
          <h2 className="text-sm font-medium text-fg">Daily log entry</h2>
          <p className="mt-1 text-xs text-muted">
            The selected unused entry will be submitted with attendance.
          </p>
        </div>
        <Link
          to="/log-rotations"
          className="inline-flex items-center gap-1 text-xs text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]"
        >
          Manage log rotations
          <ArrowUpRight size={13} aria-hidden="true" />
        </Link>
      </div>

      {preview.queuedEntries.length === 0 ? (
        <p className="px-4 py-5 text-sm text-muted">
          No unused log entries. Add one in Log Rotation before submitting.
        </p>
      ) : (
        <div className="space-y-4 p-4">
          <label
            htmlFor="clock-in-entry"
            className="block text-xs mono uppercase tracking-wide text-muted"
          >
            Queued log entry
          </label>
          <select
            id="clock-in-entry"
            value={preview.selectedEntryId ?? ''}
            onChange={(event) => onSelectEntry(event.currentTarget.value)}
            disabled={isSubmitting}
            className="h-9 w-full rounded border border-c bg-transparent px-3 text-sm text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]"
          >
            {preview.queuedEntries.map((entry, index) => (
              <option key={entry.id} value={entry.id}>
                #{index + 1} {index === 0 ? '· Next' : ''} ·{' '}
                {entry.activityLog.slice(0, 70)}
              </option>
            ))}
          </select>
          {selectedEntry && (
            <dl className="grid gap-3 border-t border-c pt-4 sm:grid-cols-3">
              <div className="space-y-1">
                <dt className="text-xs mono uppercase tracking-wide text-muted">
                  Activity · #{selectedIndex + 1}
                </dt>
                <dd className="whitespace-pre-wrap text-sm text-fg">
                  {selectedEntry.activityLog}
                </dd>
              </div>
              <div className="space-y-1">
                <dt className="text-xs mono uppercase tracking-wide text-muted">
                  Lesson learned
                </dt>
                <dd className="whitespace-pre-wrap text-sm text-fg">
                  {selectedEntry.lessonLearned}
                </dd>
              </div>
              <div className="space-y-1">
                <dt className="text-xs mono uppercase tracking-wide text-muted">
                  Obstacles
                </dt>
                <dd className="whitespace-pre-wrap text-sm text-fg">
                  {selectedEntry.obstacles}
                </dd>
              </div>
            </dl>
          )}
        </div>
      )}
    </div>
  );
}

function SubmitAction({
  preview,
  isSubmitting,
  onSubmit,
}: Pick<ClockInPreviewProps, 'preview' | 'isSubmitting' | 'onSubmit'>) {
  const canOverride =
    preview.state === 'guarded' &&
    preview.attendanceId === null &&
    preview.location.name !== null &&
    preview.location.latitude !== null &&
    preview.location.longitude !== null &&
    preview.queuedEntries.length > 0;
  const canSubmit =
    preview.state === 'ready' && preview.selectedEntryId !== null;

  return (
    <div className="flex flex-col gap-3 rounded border border-c bg-card p-4 sm:flex-row sm:items-center sm:justify-between">
      <p className="max-w-2xl text-sm text-muted">
        This sends today’s attendance and the selected daily log to Monev.
      </p>
      {preview.state === 'guarded' ? (
        <Button
          type="button"
          onClick={() => onSubmit(true)}
          disabled={!canOverride || isSubmitting}
        >
          {isSubmitting ? 'Submitting...' : 'Submit Anyway (Override Guard)'}
        </Button>
      ) : (
        <Button
          type="button"
          onClick={() => onSubmit(false)}
          disabled={!canSubmit || isSubmitting}
        >
          {isSubmitting ? 'Submitting...' : 'Submit Clock-In'}
        </Button>
      )}
    </div>
  );
}

export function ClockInPreview(props: ClockInPreviewProps) {
  return (
    <section aria-labelledby="clock-in-preview-heading" className="space-y-4">
      <GuardAndLocation preview={props.preview} />
      <QueuedEntry
        preview={props.preview}
        isSubmitting={props.isSubmitting}
        onSelectEntry={props.onSelectEntry}
      />
      <SubmitAction
        preview={props.preview}
        isSubmitting={props.isSubmitting}
        onSubmit={props.onSubmit}
      />
    </section>
  );
}
