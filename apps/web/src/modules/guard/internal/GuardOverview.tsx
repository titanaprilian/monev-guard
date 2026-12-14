import { Link } from '@tanstack/react-router';
import { WEEKDAYS, type GuardConfig } from '@repo/contracts';
import { Button } from '@/components/ui/button';
import { GuardStatusBadge } from './GuardStatusBadge';
import { getGuardStatus } from './guardStatus';
import { useGuardConfig } from './useGuardConfig';

function scheduledDays(config: GuardConfig): string {
  const workingDays = WEEKDAYS.filter((day) => !config.offDays.includes(day));
  if (
    workingDays.length === 5 &&
    workingDays[0] === 'monday' &&
    workingDays[4] === 'friday'
  ) {
    return 'Monday through Friday';
  }
  if (workingDays.length === 0) return 'No scheduled workdays';
  return workingDays
    .map((day) => day.charAt(0).toUpperCase() + day.slice(1))
    .join(', ');
}

function guardStatus(config: GuardConfig): string {
  if (!config.autoAbsen) return 'Automatic attendance is paused.';
  if (!config.siapkerjaConnected) {
    return 'Connect your SiapKerja account to enable automatic attendance.';
  }
  if (
    !config.location ||
    config.latitude === null ||
    config.longitude === null
  ) {
    return 'Add a check-in location and coordinates to finish guard setup.';
  }
  return 'Automatic attendance is enabled.';
}

export function GuardOverview() {
  const { state, reload } = useGuardConfig();

  return (
    <section
      aria-labelledby="guard-overview-heading"
      className="sheet sheet-lift"
    >
      <div className="px-4 py-3 border-b border-c flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <h2
            id="guard-overview-heading"
            className="text-sm font-medium text-fg"
          >
            Attendance guard
          </h2>
          {state.status === 'ready' && (
            <GuardStatusBadge
              status={getGuardStatus({
                autoAbsen: state.config.autoAbsen,
                siapkerjaConnected: state.config.siapkerjaConnected,
                hasLocation: Boolean(state.config.location),
                hasCoordinates:
                  state.config.latitude !== null &&
                  state.config.longitude !== null,
              })}
            />
          )}
        </div>
        <Link
          to="/guard"
          className="text-xs font-medium text-[var(--primary)] hover:underline underline-offset-4"
        >
          Guard settings
        </Link>
      </div>

      <div className="p-4">
        {state.status === 'loading' && (
          <p role="status" aria-busy="true" className="text-xs mono text-muted">
            Loading guard settings...
          </p>
        )}
        {state.status === 'error' && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p role="alert" className="text-sm text-[var(--error)]">
              {state.message}
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void reload()}
            >
              Retry
            </Button>
          </div>
        )}
        {state.status === 'ready' && (
          <>
            <p className="text-sm font-medium text-fg">
              {guardStatus(state.config)}
            </p>
            {!state.config.siapkerjaConnected && (
              <p className="mt-1.5">
                <Link
                  to="/profile"
                  className="text-xs font-medium text-[var(--primary)] hover:underline underline-offset-4"
                >
                  Connect SiapKerja in Account Settings
                </Link>
              </p>
            )}
            <dl className="mt-3 grid gap-2 sm:grid-cols-3">
              <div>
                <dt className="text-xs mono text-muted uppercase tracking-wide">
                  Schedule
                </dt>
                <dd className="text-sm text-fg mono tabular-nums">
                  {state.config.clockInTime} WIB
                </dd>
              </div>
              <div>
                <dt className="text-xs mono text-muted uppercase tracking-wide">
                  Working days
                </dt>
                <dd className="text-sm text-fg">
                  {scheduledDays(state.config)}
                </dd>
              </div>
              <div>
                <dt className="text-xs mono text-muted uppercase tracking-wide">
                  Holidays
                </dt>
                <dd className="text-sm text-fg">
                  {state.config.skipNationalHolidays
                    ? 'Skips national holidays'
                    : 'Runs on national holidays'}
                </dd>
              </div>
            </dl>
          </>
        )}
      </div>
    </section>
  );
}
