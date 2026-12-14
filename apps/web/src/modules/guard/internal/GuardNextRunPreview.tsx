import { CalendarClock, MapPin } from 'lucide-react';
import type { GuardConfig, Weekday } from '@repo/contracts';
import { cn } from '@/lib/utils';
import type { GuardStatusKind } from './guardStatus';

export interface GuardNextRunPreviewProps {
  config: GuardConfig;
  autoAbsen: boolean;
  clockInTime: string;
  offDays: readonly Weekday[];
  skipNationalHolidays: boolean;
  location: string;
  latitude: string;
  longitude: string;
  guardStatus: GuardStatusKind;
  nextRun: string | null;
}

const PREVIEW_STATE_META: Record<
  GuardStatusKind,
  { label: string; dotClass: string; textClass: string }
> = {
  armed: {
    label: 'Armed — Auto-Absen active',
    dotClass: 'bg-[var(--success)]',
    textClass: 'text-[var(--success)]',
  },
  incomplete: {
    label: 'Incomplete — Setup required',
    dotClass: 'bg-[var(--warning)]',
    textClass: 'text-[var(--warning)]',
  },
  paused: {
    label: 'Paused — Manual clock-in',
    dotClass: 'bg-[var(--muted)]',
    textClass: 'text-muted',
  },
};

function formatOffDaysSummary(offDays: readonly Weekday[]): string {
  if (offDays.length === 0) {
    return 'None (runs daily)';
  }
  return offDays
    .map((day) => day.charAt(0).toUpperCase() + day.slice(1, 3))
    .join(', ');
}

function formatCoordinates(latitude: string, longitude: string): string | null {
  const lat = latitude.trim();
  const lng = longitude.trim();
  if (!lat || !lng) {
    return null;
  }
  const parsedLat = Number(lat);
  const parsedLng = Number(lng);
  if (!Number.isFinite(parsedLat) || !Number.isFinite(parsedLng)) {
    return null;
  }
  return `${parsedLat.toFixed(4)}, ${parsedLng.toFixed(4)}`;
}

export function GuardNextRunPreview({
  config,
  clockInTime,
  offDays,
  skipNationalHolidays,
  location,
  latitude,
  longitude,
  guardStatus,
  nextRun,
}: GuardNextRunPreviewProps) {
  const stateMeta = PREVIEW_STATE_META[guardStatus];
  const coordinates = formatCoordinates(latitude, longitude);
  const effectiveLocation =
    location.trim() ||
    (config.locationFromProfile ? config.location : null) ||
    null;

  return (
    <aside
      aria-label="Next Run Preview"
      data-guard-state={guardStatus}
      className="sheet sheet-lift lg:sticky lg:top-5"
    >
      <div className="px-4 py-3 border-b border-c flex items-center justify-between gap-2">
        <h2 className="font-medium text-sm text-fg flex items-center gap-2">
          <CalendarClock size={15} strokeWidth={2} aria-hidden="true" />
          Next Run Preview
        </h2>
      </div>

      <dl className="divide-y divide-[var(--border)] text-sm">
        <div className="px-4 py-3 space-y-1 hover-bg transition-colors">
          <dt className="text-xs mono text-muted uppercase tracking-wide">
            Guard State
          </dt>
          <dd className="flex items-center gap-2 text-xs font-medium mono">
            <span
              className={cn('size-2 rounded-full shrink-0', stateMeta.dotClass)}
              aria-hidden="true"
            />
            <span className={stateMeta.textClass}>{stateMeta.label}</span>
          </dd>
        </div>

        <div className="px-4 py-3 space-y-1 hover-bg transition-colors">
          <dt className="text-xs mono text-muted uppercase tracking-wide">
            Next Scheduled Window
          </dt>
          <dd className="text-sm font-medium text-fg mono tabular-nums">
            {guardStatus === 'armed' && nextRun
              ? nextRun
              : guardStatus === 'paused'
                ? 'Not scheduled while paused'
                : 'Complete setup to schedule'}
          </dd>
          <dd className="text-xs text-muted mono tabular-nums">
            Target: {clockInTime || '--:--'} WIB (17:00–23:00)
          </dd>
        </div>

        <div className="px-4 py-3 space-y-1 hover-bg transition-colors">
          <dt className="text-xs mono text-muted uppercase tracking-wide">
            Schedule Rules
          </dt>
          <dd className="text-xs text-fg">
            Off-days:{' '}
            <span className="mono">{formatOffDaysSummary(offDays)}</span>
          </dd>
          <dd className="text-xs text-muted">
            National holidays:{' '}
            <span className="mono">
              {skipNationalHolidays ? 'Skipped' : 'Included'}
            </span>
          </dd>
        </div>

        <div className="px-4 py-3 space-y-1 hover-bg transition-colors">
          <dt className="text-xs mono text-muted uppercase tracking-wide flex items-center gap-1.5">
            <MapPin size={12} strokeWidth={2} aria-hidden="true" />
            Active Coordinates
          </dt>
          <dd className="text-xs font-medium text-fg mono tabular-nums">
            {coordinates ?? 'Not set'}
          </dd>
          <dd className="text-xs text-muted break-words">
            {effectiveLocation ?? 'No check-in location set'}
          </dd>
        </div>
      </dl>
    </aside>
  );
}
