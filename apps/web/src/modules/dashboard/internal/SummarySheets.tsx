import { Link } from '@tanstack/react-router';
import type { GuardConfig } from '@repo/contracts';
import { Button } from '@/components/ui/button';
import type { DashboardSummary, SourceState } from './useDashboardSummary';

const SHEET_LIFT_CLASSES =
  'sheet transition motion-safe:hover:-translate-y-[3px] hover:border-[var(--primary)] hover:shadow-sheet-hover';

function SummaryError({
  message,
  onRetry,
}: {
  message: string;
  onRetry: () => void;
}) {
  return (
    <div className="space-y-3">
      <p role="alert" className="text-sm text-[var(--error)]">
        {message}
      </p>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="w-full"
        onClick={onRetry}
      >
        Retry
      </Button>
    </div>
  );
}

function SummaryLoading({ label }: { label: string }) {
  return (
    <p role="status" aria-busy="true" className="text-xs mono text-muted">
      {label}
    </p>
  );
}

function guardLabel(config: GuardConfig): string {
  if (!config.autoAbsen) return 'Paused';
  if (
    !config.siapkerjaConnected ||
    !config.location ||
    config.latitude === null ||
    config.longitude === null
  ) {
    return 'Setup incomplete';
  }
  return 'Armed';
}

function TonightSheetBody({
  state,
  onRetry,
}: {
  state: SourceState<GuardConfig>;
  onRetry: () => void;
}) {
  if (state.status === 'loading') {
    return <SummaryLoading label="Loading tonight’s guard…" />;
  }
  if (state.status === 'error') {
    return <SummaryError message={state.message} onRetry={onRetry} />;
  }
  const config = state.data;
  const label = guardLabel(config);
  const badgeClass =
    label === 'Armed'
      ? 'border-[var(--success)] text-[var(--success)]'
      : label === 'Setup incomplete'
        ? 'border-[var(--warning)] text-[var(--warning)]'
        : 'border-c text-muted';
  return (
    <div className="space-y-2">
      <p>
        <span
          className={`inline-flex items-center gap-1.5 rounded border bg-panel px-2 py-0.5 text-xs font-medium mono tabular-nums ${badgeClass}`}
        >
          <span
            aria-hidden="true"
            className="size-1.5 rounded-full bg-current"
          />
          {label}
        </span>
      </p>
      <dl className="grid gap-2">
        <div>
          <dt className="text-xs text-muted">Scheduled clock-in</dt>
          <dd className="text-sm text-fg mono tabular-nums">
            {config.clockInTime} WIB
          </dd>
        </div>
        <div>
          <dt className="text-xs text-muted">National holidays</dt>
          <dd className="text-sm text-fg">
            {config.skipNationalHolidays
              ? 'Skips national holidays'
              : 'Runs on national holidays'}
          </dd>
        </div>
      </dl>
      {!config.siapkerjaConnected && (
        <Link
          to="/profile"
          className="inline-block text-xs font-medium text-[var(--primary)] hover:underline underline-offset-4"
        >
          Connect SiapKerja in Account Settings
        </Link>
      )}
    </div>
  );
}

export function SummarySheets({
  summary,
  onRetry,
}: {
  summary: DashboardSummary;
  onRetry: () => void;
}) {
  const queue =
    summary.queue.status === 'ready'
      ? summary.queue.data
          .filter((entry) => !entry.used)
          .sort((a, b) => a.position - b.position)
      : [];
  const usedCount =
    summary.queue.status === 'ready'
      ? summary.queue.data.filter((entry) => entry.used).length
      : 0;
  const records = summary.month.status === 'ready' ? summary.month.data : [];
  const presentCount = records.filter(
    (record) => record.status.toUpperCase() === 'PRESENT'
  ).length;
  const absentCount = records.filter(
    (record) => record.status.toUpperCase() === 'ABSENT'
  ).length;

  return (
    <div className="grid gap-4 md:grid-cols-3">
      <section aria-labelledby="tonight-heading" className={SHEET_LIFT_CLASSES}>
        <div className="border-b border-c px-4 py-3">
          <h2 id="tonight-heading" className="text-sm font-medium text-fg">
            Tonight · Auto-Absen
          </h2>
        </div>
        <div className="p-4">
          <TonightSheetBody state={summary.guard} onRetry={onRetry} />
        </div>
      </section>

      <section aria-labelledby="queue-heading" className={SHEET_LIFT_CLASSES}>
        <div className="border-b border-c px-4 py-3">
          <h2 id="queue-heading" className="text-sm font-medium text-fg">
            Logbook queue
          </h2>
        </div>
        <div className="p-4">
          {summary.queue.status === 'loading' && (
            <SummaryLoading label="Loading the logbook queue…" />
          )}
          {summary.queue.status === 'error' && (
            <SummaryError message={summary.queue.message} onRetry={onRetry} />
          )}
          {summary.queue.status === 'ready' && (
            <div className="space-y-2">
              <p className="text-sm text-fg mono tabular-nums">
                {queue.length} queued · {usedCount} used
              </p>
              <div>
                <p className="text-xs text-muted">#1 Next</p>
                <p className="mt-0.5 text-sm text-fg line-clamp-2 break-words">
                  {queue[0]
                    ? queue[0].activityLog
                    : 'Queue empty — Auto-Absen has nothing to submit.'}
                </p>
              </div>
            </div>
          )}
        </div>
      </section>

      <section aria-labelledby="monthly-heading" className={SHEET_LIFT_CLASSES}>
        <div className="border-b border-c px-4 py-3">
          <h2 id="monthly-heading" className="text-sm font-medium text-fg">
            This month
          </h2>
        </div>
        <div className="p-4">
          {summary.month.status === 'loading' && (
            <SummaryLoading label="Loading this month’s record…" />
          )}
          {summary.month.status === 'disconnected' && (
            <div className="space-y-2">
              <p className="text-sm text-muted">
                Connect your SiapKerja account to load this month’s attendance
                records.
              </p>
              <Link
                to="/profile"
                className="inline-block text-xs font-medium text-[var(--primary)] hover:underline underline-offset-4"
              >
                Connect SiapKerja in Account Settings
              </Link>
            </div>
          )}
          {summary.month.status === 'error' && (
            <SummaryError message={summary.month.message} onRetry={onRetry} />
          )}
          {summary.month.status === 'ready' && (
            <div className="space-y-2">
              <p className="text-sm text-fg mono tabular-nums">
                {presentCount} present · {absentCount} absent · {records.length}{' '}
                records
              </p>
              <p className="text-xs text-muted">
                Verified check-ins carry the emerald ink-stamp ring below.
              </p>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
