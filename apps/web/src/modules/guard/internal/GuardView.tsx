import { useEffect, useState, type FormEvent } from 'react';
import { Link } from '@tanstack/react-router';
import { ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import {
  WEEKDAYS,
  type GuardConfig,
  type UpdateGuardConfigInput,
  type Weekday,
} from '@repo/contracts';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { GuardCoordinatePicker } from './GuardCoordinatePicker';
import { GuardNextRunPreview } from './GuardNextRunPreview';
import { GuardNotificationsCard } from './GuardNotificationsCard';
import { GuardStatusBadge } from './GuardStatusBadge';
import {
  computeNextScheduledRun,
  getGuardStatus,
  type GuardStatusKind,
} from './guardStatus';
import { useGuardConfig } from './useGuardConfig';

type Draft = {
  autoAbsen: boolean;
  clockInTime: string;
  offDays: Weekday[];
  skipNationalHolidays: boolean;
  location: string;
  latitude: string;
  longitude: string;
};

function toDraft(config: GuardConfig): Draft {
  return {
    autoAbsen: config.autoAbsen && config.siapkerjaConnected,
    clockInTime: config.clockInTime,
    offDays: config.offDays,
    skipNationalHolidays: config.skipNationalHolidays,
    location: config.locationFromProfile ? '' : (config.location ?? ''),
    latitude: config.latitude === null ? '' : String(config.latitude),
    longitude: config.longitude === null ? '' : String(config.longitude),
  };
}

const CLOCK_IN_HOURS = Array.from({ length: 7 }, (_, index) =>
  String(17 + index).padStart(2, '0')
);
const CLOCK_IN_MINUTES = Array.from({ length: 60 }, (_, index) =>
  String(index).padStart(2, '0')
);

function parseClockInTime(time: string): { hour: string; minute: string } {
  const [rawHour, rawMinute] = time.split(':');
  const hourValue = Number.parseInt(rawHour ?? '', 10);
  const minuteValue = Number.parseInt(rawMinute ?? '', 10);
  const hour =
    Number.isInteger(hourValue) && hourValue >= 17 && hourValue <= 23
      ? hourValue
      : 17;
  let minute =
    Number.isInteger(minuteValue) && minuteValue >= 0 && minuteValue <= 59
      ? minuteValue
      : 0;
  if (hour === 23) {
    minute = 0;
  }
  return {
    hour: String(hour).padStart(2, '0'),
    minute: String(minute).padStart(2, '0'),
  };
}

function parseCoordinateValue(value: string): number | null {
  const trimmed = value.trim();
  if (!trimmed) {
    return null;
  }
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : Number.NaN;
}

function normalizeOffDays(offDays: readonly Weekday[]): string {
  return WEEKDAYS.filter((day) => offDays.includes(day)).join(',');
}

function isDraftDirty(draft: Draft, config: GuardConfig): boolean {
  const initial = toDraft(config);
  return (
    draft.autoAbsen !== initial.autoAbsen ||
    draft.clockInTime !== initial.clockInTime ||
    normalizeOffDays(draft.offDays) !== normalizeOffDays(initial.offDays) ||
    draft.skipNationalHolidays !== initial.skipNationalHolidays ||
    draft.location.trim() !== initial.location.trim() ||
    draft.latitude.trim() !== initial.latitude.trim() ||
    draft.longitude.trim() !== initial.longitude.trim()
  );
}

function parseValidatedCoordinates(
  rawLatitude: string,
  rawLongitude: string
): { error: string } | { latitude: number | null; longitude: number | null } {
  const latitude = parseCoordinateValue(rawLatitude);
  const longitude = parseCoordinateValue(rawLongitude);
  if (Number.isNaN(latitude) || Number.isNaN(longitude)) {
    return { error: 'Latitude and longitude must be valid numbers.' };
  }
  if ((latitude === null) !== (longitude === null)) {
    return {
      error: 'Enter both latitude and longitude, or leave both empty.',
    };
  }
  if (latitude === null || longitude === null) {
    return { latitude: null, longitude: null };
  }
  if (latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) {
    return {
      error:
        'Latitude must be between -90 and 90, and longitude between -180 and 180.',
    };
  }
  return { latitude, longitude };
}

function validateGuardDraft(
  draft: Draft,
  config: GuardConfig
): { error: string } | { input: UpdateGuardConfigInput } {
  const coords = parseValidatedCoordinates(draft.latitude, draft.longitude);
  if ('error' in coords) {
    return coords;
  }

  const effectiveLocation =
    draft.location.trim() ||
    (config.locationFromProfile ? config.location : null);
  if (draft.autoAbsen && !effectiveLocation) {
    return {
      error: 'Enter a check-in location before arming Auto-Absen.',
    };
  }
  if (
    draft.autoAbsen &&
    (coords.latitude === null || coords.longitude === null)
  ) {
    return {
      error:
        'Enter latitude and longitude coordinates before arming Auto-Absen.',
    };
  }

  return {
    input: {
      autoAbsen: draft.autoAbsen,
      clockInTime: draft.clockInTime,
      offDays: WEEKDAYS.filter((day) => draft.offDays.includes(day)),
      skipNationalHolidays: draft.skipNationalHolidays,
      location: draft.location.trim() || null,
      latitude: coords.latitude,
      longitude: coords.longitude,
    },
  };
}

function deriveGuardMeta(
  draft: Draft,
  config: GuardConfig
): {
  isDirty: boolean;
  guardStatus: GuardStatusKind;
  nextRun: string | null;
} {
  const coords = parseValidatedCoordinates(draft.latitude, draft.longitude);
  const hasCoordinates =
    !('error' in coords) &&
    coords.latitude !== null &&
    coords.longitude !== null;
  const hasLocation = Boolean(
    draft.location.trim() ||
    (config.locationFromProfile ? config.location : null)
  );
  const guardStatus = getGuardStatus({
    autoAbsen: draft.autoAbsen,
    siapkerjaConnected: config.siapkerjaConnected,
    hasLocation,
    hasCoordinates,
  });
  return {
    isDirty: isDraftDirty(draft, config),
    guardStatus,
    nextRun:
      guardStatus === 'armed'
        ? computeNextScheduledRun(draft.clockInTime, draft.offDays)
        : null,
  };
}

function GuardStatusHeader({
  autoAbsen,
  siapkerjaConnected,
  isSaving,
  guardStatus,
  nextRun,
  onToggle,
}: {
  autoAbsen: boolean;
  siapkerjaConnected: boolean;
  isSaving: boolean;
  guardStatus: GuardStatusKind;
  nextRun: string | null;
  onToggle: (checked: boolean) => void;
}) {
  return (
    <div className="rounded-sheet border border-c bg-panel shadow-sm p-3.5 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <Switch
            id="guard-auto-absen"
            checked={autoAbsen}
            onCheckedChange={onToggle}
            disabled={!siapkerjaConnected || isSaving}
          />
          <Label
            htmlFor="guard-auto-absen"
            className="text-sm font-semibold text-fg"
          >
            Enable Auto-Absen
          </Label>
        </div>
        <GuardStatusBadge status={guardStatus} />
      </div>
      <p className="text-xs text-muted">
        Clock in automatically between{' '}
        <span className="mono tabular-nums">17:00</span> and{' '}
        <span className="mono tabular-nums">23:00</span> WIB on working days,
        after the normal manual clock-in window.
      </p>
      {guardStatus === 'armed' && nextRun && (
        <p className="text-xs mono tabular-nums text-fg pt-2 border-t border-c">
          Next scheduled run: {nextRun}
        </p>
      )}
    </div>
  );
}

function GuardLoadFallback({
  status,
  message,
  onRetry,
}: {
  status: 'loading' | 'error';
  message?: string;
  onRetry: () => void;
}) {
  return (
    <section className="sheet sheet-lift px-4 py-8 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      {status === 'loading' ? (
        <p role="status" aria-busy="true" className="text-xs mono text-muted">
          Loading guard settings...
        </p>
      ) : (
        <>
          <p role="alert" className="text-sm text-[var(--error)]">
            {message}
          </p>
          <Button type="button" variant="outline" size="sm" onClick={onRetry}>
            Retry
          </Button>
        </>
      )}
    </section>
  );
}

function GuardFormMessages({
  formError,
  saveError,
  notice,
}: {
  formError: string | null;
  saveError: string | null;
  notice: string | null;
}) {
  return (
    <>
      {formError && (
        <p
          role="alert"
          className="rounded-control border border-[var(--error)] bg-panel px-3 py-2 shadow-sm text-xs text-[var(--error)]"
        >
          {formError}
        </p>
      )}
      {saveError && (
        <p
          role="alert"
          className="rounded-control border border-[var(--error)] bg-panel px-3 py-2 shadow-sm text-xs text-[var(--error)]"
        >
          {saveError}
        </p>
      )}
      {notice && (
        <p
          role="status"
          className="rounded-control border border-[var(--success)] bg-panel px-3 py-2 shadow-sm text-xs text-[var(--success)]"
        >
          {notice}
        </p>
      )}
    </>
  );
}

function SiapkerjaLinkBanner() {
  return (
    <div
      role="status"
      className="bg-panel border border-c rounded-sheet shadow-sheet px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
    >
      <p className="text-xs text-muted">
        Connect your SiapKerja account to enable Auto-Absen and sync your
        company address.
      </p>
      <Link
        to="/profile"
        className="text-xs font-medium text-[var(--primary)] hover:underline underline-offset-4 shrink-0"
      >
        Connect SiapKerja in Account Settings
      </Link>
    </div>
  );
}

function GuardSettingsCard({
  config,
  draft,
  meta,
  isSaving,
  formError,
  saveError,
  notice,
  onUpdateDraft,
  onToggleOffDay,
  onReset,
  onSubmit,
}: {
  config: GuardConfig;
  draft: Draft;
  meta: {
    isDirty: boolean;
    guardStatus: GuardStatusKind;
    nextRun: string | null;
  };
  isSaving: boolean;
  formError: string | null;
  saveError: string | null;
  notice: string | null;
  onUpdateDraft: (updater: (current: Draft) => Draft) => void;
  onToggleOffDay: (day: Weekday, checked: boolean) => void;
  onReset: () => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
}) {
  return (
    <section className="sheet sheet-lift">
      <div className="px-4 py-3 border-b border-c flex items-center justify-between gap-3">
        <h2 className="font-medium text-sm text-fg flex items-center gap-2">
          <ShieldCheck size={15} strokeWidth={2} aria-hidden="true" />
          Guard settings
        </h2>
        <span className="text-xs mono text-muted">
          {config.siapkerjaConnected
            ? 'SiapKerja linked'
            : 'SiapKerja not linked'}
        </span>
      </div>

      <form onSubmit={onSubmit} className="p-4 space-y-5">
        <GuardStatusHeader
          autoAbsen={draft.autoAbsen}
          siapkerjaConnected={config.siapkerjaConnected}
          isSaving={isSaving}
          guardStatus={meta.guardStatus}
          nextRun={meta.nextRun}
          onToggle={(checked) =>
            onUpdateDraft((current) => ({ ...current, autoAbsen: checked }))
          }
        />

        <fieldset className="space-y-1.5">
          <legend className="text-sm font-medium leading-none text-fg">
            Clock-in time (WIB)
          </legend>
          <div className="flex flex-wrap gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="guard-clock-in-hour">Hour</Label>
              <Select
                value={parseClockInTime(draft.clockInTime).hour}
                onValueChange={(hour) => {
                  const current = parseClockInTime(draft.clockInTime);
                  const minute = hour === '23' ? '00' : current.minute;
                  onUpdateDraft((draftCurrent) => ({
                    ...draftCurrent,
                    clockInTime: `${hour}:${minute}`,
                  }));
                }}
                disabled={isSaving}
              >
                <SelectTrigger
                  id="guard-clock-in-hour"
                  aria-label="Clock-in hour"
                  aria-describedby="guard-clock-in-hint"
                  className="w-24 mono tabular-nums"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CLOCK_IN_HOURS.map((hour) => (
                    <SelectItem
                      key={hour}
                      value={hour}
                      className="mono tabular-nums"
                    >
                      {hour}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="guard-clock-in-minute">Minute</Label>
              <Select
                value={parseClockInTime(draft.clockInTime).minute}
                onValueChange={(minute) => {
                  const current = parseClockInTime(draft.clockInTime);
                  onUpdateDraft((draftCurrent) => ({
                    ...draftCurrent,
                    clockInTime: `${current.hour}:${minute}`,
                  }));
                }}
                disabled={
                  isSaving || parseClockInTime(draft.clockInTime).hour === '23'
                }
              >
                <SelectTrigger
                  id="guard-clock-in-minute"
                  aria-label="Clock-in minute"
                  aria-describedby="guard-clock-in-hint"
                  className="w-28 mono tabular-nums"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(parseClockInTime(draft.clockInTime).hour === '23'
                    ? ['00']
                    : CLOCK_IN_MINUTES
                  ).map((minute) => (
                    <SelectItem
                      key={minute}
                      value={minute}
                      className="mono tabular-nums"
                    >
                      {minute}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <p id="guard-clock-in-hint" className="text-xs text-muted">
            Auto clock-in runs in a 17:00-23:00 WIB window, after standard
            working hours and before the MagangHub daily cutoff.
          </p>
        </fieldset>

        <fieldset className="space-y-2">
          <legend className="text-xs mono text-muted uppercase tracking-wide">
            Weekly off-days
          </legend>
          <div className="flex flex-wrap gap-x-4 gap-y-2">
            {WEEKDAYS.map((day) => (
              <label
                key={day}
                className="flex items-center gap-2 text-sm text-fg rounded-full border border-c px-2.5 py-1 transition-colors hover:bg-[var(--hover)] motion-safe:active:translate-y-px"
              >
                <Checkbox
                  aria-label={day.charAt(0).toUpperCase() + day.slice(1)}
                  checked={draft.offDays.includes(day)}
                  onCheckedChange={(checked) => onToggleOffDay(day, checked)}
                  disabled={isSaving}
                />
                <span>{day.charAt(0).toUpperCase() + day.slice(1)}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <div className="flex items-start gap-2">
          <Checkbox
            id="guard-skip-holidays"
            checked={draft.skipNationalHolidays}
            onCheckedChange={(checked) =>
              onUpdateDraft((current) => ({
                ...current,
                skipNationalHolidays: checked,
              }))
            }
            disabled={isSaving}
          />
          <div>
            <Label htmlFor="guard-skip-holidays">Skip national holidays</Label>
            <p className="text-xs text-muted">
              Skip Auto-Absen on Indonesian national holidays.
            </p>
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="guard-location">Check-in location</Label>
          <Input
            id="guard-location"
            value={draft.location}
            onChange={(event) =>
              onUpdateDraft((current) => ({
                ...current,
                location: event.target.value,
              }))
            }
            disabled={isSaving}
            placeholder="e.g. Jl. Jenderal Sudirman 1, Jakarta"
          />
          {config.locationFromProfile && config.location && (
            <p className="text-xs text-muted">
              Using your SiapKerja company address: {config.location}
            </p>
          )}
        </div>

        <GuardCoordinatePicker
          latitude={draft.latitude}
          longitude={draft.longitude}
          disabled={isSaving}
          onCoordinatesChange={(latitude, longitude) =>
            onUpdateDraft((current) => ({ ...current, latitude, longitude }))
          }
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="guard-latitude">Latitude</Label>
            <Input
              id="guard-latitude"
              type="text"
              inputMode="decimal"
              value={draft.latitude}
              onChange={(event) =>
                onUpdateDraft((current) => ({
                  ...current,
                  latitude: event.target.value,
                }))
              }
              disabled={isSaving}
              placeholder="-6.2000"
              className="mono tabular-nums"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="guard-longitude">Longitude</Label>
            <Input
              id="guard-longitude"
              type="text"
              inputMode="decimal"
              value={draft.longitude}
              onChange={(event) =>
                onUpdateDraft((current) => ({
                  ...current,
                  longitude: event.target.value,
                }))
              }
              disabled={isSaving}
              placeholder="106.8167"
              className="mono tabular-nums"
            />
          </div>
        </div>

        <GuardFormMessages
          formError={formError}
          saveError={saveError}
          notice={notice}
        />

        <div className="border-t border-c pt-3 flex flex-wrap items-center gap-2">
          <Button type="submit" disabled={isSaving} aria-busy={isSaving}>
            {isSaving ? 'Saving...' : 'Save guard settings'}
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={!meta.isDirty || isSaving}
            onClick={onReset}
          >
            Reset
          </Button>
          {meta.isDirty && (
            <span className="text-xs rounded-full border border-[var(--warning)] bg-panel px-2 py-0.5 mono tabular-nums text-[var(--warning)]">
              Unsaved changes
            </span>
          )}
        </div>
      </form>
    </section>
  );
}

export function GuardView() {
  const { state, reload, save, isSaving, saveError } = useGuardConfig();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const config = state.status === 'ready' ? state.config : null;

  useEffect(() => {
    if (config) {
      setDraft(toDraft(config));
    }
  }, [config]);

  const updateDraft = (updater: (current: Draft) => Draft) => {
    setNotice(null);
    setDraft((current) => (current ? updater(current) : current));
  };

  const toggleOffDay = (day: Weekday, checked: boolean) => {
    updateDraft((current) => ({
      ...current,
      offDays: checked
        ? [...current.offDays, day]
        : current.offDays.filter((value) => value !== day),
    }));
  };

  const handleReset = () => {
    if (!config) {
      return;
    }
    setDraft(toDraft(config));
    setFormError(null);
    setNotice(null);
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!draft || !config) {
      return;
    }

    const result = validateGuardDraft(draft, config);
    if ('error' in result) {
      setFormError(result.error);
      setNotice(null);
      return;
    }

    setFormError(null);
    setNotice(null);

    const saved = await save(result.input);
    if (saved) {
      setNotice('Guard settings saved.');
      toast.success('Guard settings saved.');
    }
  };

  const meta = config && draft ? deriveGuardMeta(draft, config) : null;

  return (
    <div className="space-y-5 max-w-6xl mx-auto">
      <header className="pb-3 border-b-2 border-c">
        <h1 className="text-lg font-semibold text-fg">Auto-Absen & Guard</h1>
        <p className="text-xs text-muted">
          Schedule automatic clock-in, weekly off-days, holiday skipping, and
          your check-in location.
        </p>
      </header>

      {state.status !== 'ready' && (
        <GuardLoadFallback
          status={state.status}
          message={state.status === 'error' ? state.message : undefined}
          onRetry={() => void reload()}
        />
      )}

      {config && draft && meta && (
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_340px] gap-6 items-start">
          <div className="space-y-5 min-w-0">
            {!config.siapkerjaConnected && <SiapkerjaLinkBanner />}
            <GuardSettingsCard
              config={config}
              draft={draft}
              meta={meta}
              isSaving={isSaving}
              formError={formError}
              saveError={saveError}
              notice={notice}
              onUpdateDraft={updateDraft}
              onToggleOffDay={toggleOffDay}
              onReset={handleReset}
              onSubmit={(event) => void handleSubmit(event)}
            />
            <GuardNotificationsCard />
          </div>

          <GuardNextRunPreview
            config={config}
            autoAbsen={draft.autoAbsen}
            clockInTime={draft.clockInTime}
            offDays={draft.offDays}
            skipNationalHolidays={draft.skipNationalHolidays}
            location={draft.location}
            latitude={draft.latitude}
            longitude={draft.longitude}
            guardStatus={meta.guardStatus}
            nextRun={meta.nextRun}
          />
        </div>
      )}
    </div>
  );
}
