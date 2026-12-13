import { useEffect, useState, type FormEvent } from 'react';
import { Link } from '@tanstack/react-router';
import { ShieldCheck } from 'lucide-react';
import {
  AUTO_CLOCK_IN_WINDOW,
  WEEKDAYS,
  type GuardConfig,
  type UpdateGuardConfigInput,
  type Weekday,
} from '@repo/contracts';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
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

function parseCoordinateValue(value: string): number | null {
  const trimmed = value.trim();
  if (!trimmed) {
    return null;
  }
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : Number.NaN;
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

  const toggleOffDay = (day: Weekday, checked: boolean) => {
    setDraft((current) =>
      current
        ? {
            ...current,
            offDays: checked
              ? [...current.offDays, day]
              : current.offDays.filter((value) => value !== day),
          }
        : current
    );
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!draft || !config) {
      return;
    }

    const latitude = parseCoordinateValue(draft.latitude);
    const longitude = parseCoordinateValue(draft.longitude);
    if (Number.isNaN(latitude) || Number.isNaN(longitude)) {
      setFormError('Latitude and longitude must be valid numbers.');
      setNotice(null);
      return;
    }
    if ((latitude === null) !== (longitude === null)) {
      setFormError('Enter both latitude and longitude, or leave both empty.');
      setNotice(null);
      return;
    }

    setFormError(null);
    setNotice(null);

    const input: UpdateGuardConfigInput = {
      autoAbsen: draft.autoAbsen,
      clockInTime: draft.clockInTime,
      offDays: WEEKDAYS.filter((day) => draft.offDays.includes(day)),
      skipNationalHolidays: draft.skipNationalHolidays,
      location: draft.location.trim() || null,
      latitude,
      longitude,
    };

    const saved = await save(input);
    if (saved) {
      setNotice('Guard settings saved.');
    }
  };

  return (
    <div className="space-y-5 max-w-3xl">
      <header className="pb-3 border-b-2 border-c">
        <h1 className="text-lg font-semibold text-fg">Auto-Absen & Guard</h1>
        <p className="text-xs text-muted">
          Schedule automatic clock-in, weekly off-days, holiday skipping, and
          your check-in location.
        </p>
      </header>

      {state.status !== 'ready' && (
        <section className="bg-card border border-c rounded px-4 py-8 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          {state.status === 'loading' ? (
            <p
              role="status"
              aria-busy="true"
              className="text-xs mono text-muted"
            >
              Loading guard settings...
            </p>
          ) : (
            <>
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
            </>
          )}
        </section>
      )}

      {config && draft && (
        <>
          {!config.siapkerjaConnected && (
            <div
              role="status"
              className="bg-panel border border-c rounded px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
            >
              <p className="text-xs text-muted">
                Connect your SiapKerja account to enable Auto-Absen and sync
                your company address.
              </p>
              <Link
                to="/profile"
                className="text-xs font-medium text-[var(--primary)] hover:underline underline-offset-4 shrink-0"
              >
                Connect SiapKerja in Account Settings
              </Link>
            </div>
          )}

          <section className="bg-card border border-c rounded">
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

            <form
              onSubmit={(event) => void handleSubmit(event)}
              className="p-4 space-y-5"
            >
              <div className="flex items-start gap-2">
                <Checkbox
                  id="guard-auto-absen"
                  checked={draft.autoAbsen}
                  onCheckedChange={(checked) =>
                    setDraft((current) =>
                      current ? { ...current, autoAbsen: checked } : current
                    )
                  }
                  disabled={!config.siapkerjaConnected || isSaving}
                />
                <div>
                  <Label htmlFor="guard-auto-absen">Enable Auto-Absen</Label>
                  <p className="text-xs text-muted">
                    Clock in automatically between 17:00 and 23:00 WIB on
                    working days, after the normal manual clock-in window.
                  </p>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="guard-clock-in">Clock-in time (WIB)</Label>
                <Input
                  id="guard-clock-in"
                  type="time"
                  min={AUTO_CLOCK_IN_WINDOW.from}
                  max={AUTO_CLOCK_IN_WINDOW.to}
                  value={draft.clockInTime}
                  onChange={(event) =>
                    setDraft((current) =>
                      current
                        ? { ...current, clockInTime: event.target.value }
                        : current
                    )
                  }
                  disabled={isSaving}
                  required
                  className="w-40"
                />
              </div>

              <fieldset className="space-y-2">
                <legend className="text-xs mono text-muted uppercase tracking-wide">
                  Weekly off-days
                </legend>
                <div className="flex flex-wrap gap-x-4 gap-y-2">
                  {WEEKDAYS.map((day) => (
                    <label
                      key={day}
                      className="flex items-center gap-2 text-sm text-fg"
                    >
                      <Checkbox
                        checked={draft.offDays.includes(day)}
                        onCheckedChange={(checked) =>
                          toggleOffDay(day, checked)
                        }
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
                    setDraft((current) =>
                      current
                        ? { ...current, skipNationalHolidays: checked }
                        : current
                    )
                  }
                  disabled={isSaving}
                />
                <div>
                  <Label htmlFor="guard-skip-holidays">
                    Skip national holidays
                  </Label>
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
                    setDraft((current) =>
                      current
                        ? { ...current, location: event.target.value }
                        : current
                    )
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

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="guard-latitude">Latitude</Label>
                  <Input
                    id="guard-latitude"
                    type="number"
                    step="any"
                    min="-90"
                    max="90"
                    value={draft.latitude}
                    onChange={(event) =>
                      setDraft((current) =>
                        current
                          ? { ...current, latitude: event.target.value }
                          : current
                      )
                    }
                    disabled={isSaving}
                    placeholder="-6.2000"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="guard-longitude">Longitude</Label>
                  <Input
                    id="guard-longitude"
                    type="number"
                    step="any"
                    min="-180"
                    max="180"
                    value={draft.longitude}
                    onChange={(event) =>
                      setDraft((current) =>
                        current
                          ? { ...current, longitude: event.target.value }
                          : current
                      )
                    }
                    disabled={isSaving}
                    placeholder="106.8167"
                  />
                </div>
              </div>

              {formError && (
                <p role="alert" className="text-xs text-[var(--error)]">
                  {formError}
                </p>
              )}
              {saveError && (
                <p role="alert" className="text-xs text-[var(--error)]">
                  {saveError}
                </p>
              )}
              {notice && (
                <p role="status" className="text-xs text-[var(--success)]">
                  {notice}
                </p>
              )}

              <div className="pt-1">
                <Button type="submit" disabled={isSaving} aria-busy={isSaving}>
                  {isSaving ? 'Saving...' : 'Save guard settings'}
                </Button>
              </div>
            </form>
          </section>
        </>
      )}
    </div>
  );
}
