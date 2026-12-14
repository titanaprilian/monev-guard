import type { Weekday } from '@repo/contracts';
import { describe, expect, it } from 'vitest';
import {
  computeNextScheduledRun,
  getGuardStatus,
} from '@/modules/guard/internal/guardStatus';

const COMPLETE = {
  autoAbsen: true,
  siapkerjaConnected: true,
  hasLocation: true,
  hasCoordinates: true,
};

const ALL_WEEKDAYS: readonly Weekday[] = [
  'sunday',
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
];

/** Builds the UTC instant whose WIB wall-clock time matches the arguments. */
function wibInstant(
  year: number,
  month: number,
  day: number,
  hours: number,
  minutes: number
): Date {
  return new Date(
    Date.UTC(year, month - 1, day, hours, minutes) - 7 * 60 * 60 * 1000
  );
}

describe('getGuardStatus', () => {
  it('returns paused when auto-absen is off, even with a complete setup', () => {
    expect(getGuardStatus({ ...COMPLETE, autoAbsen: false })).toBe('paused');
  });

  it.each([
    ['siapkerjaConnected', { siapkerjaConnected: false }],
    ['hasLocation', { hasLocation: false }],
    ['hasCoordinates', { hasCoordinates: false }],
  ] as const)('returns incomplete when %s is missing', (_label, override) => {
    expect(getGuardStatus({ ...COMPLETE, ...override })).toBe('incomplete');
  });

  it('returns armed when auto-absen is on and the setup is complete', () => {
    expect(getGuardStatus(COMPLETE)).toBe('armed');
  });
});

describe('computeNextScheduledRun', () => {
  it.each(['', '7:00', '07-00', '07:00:00', 'ab:cd'])(
    'returns null for malformed clock-in time %j',
    (clockInTime) => {
      expect(
        computeNextScheduledRun(clockInTime, [], wibInstant(2026, 1, 5, 6, 0))
      ).toBeNull();
    }
  );

  it.each(['24:00', '07:60', '99:99'])(
    'returns null for out-of-range clock-in time %s',
    (clockInTime) => {
      expect(
        computeNextScheduledRun(clockInTime, [], wibInstant(2026, 1, 5, 6, 0))
      ).toBeNull();
    }
  );

  it('schedules today when now is before the target WIB time', () => {
    expect(
      computeNextScheduledRun('07:00', [], wibInstant(2026, 1, 5, 6, 59))
    ).toBe('Mon, Jan 5 at 07:00 WIB');
  });

  it('uses the WIB date, not the UTC date, for the same-day decision', () => {
    // 2026-01-04T17:30Z is already Monday 00:30 in WIB.
    expect(
      computeNextScheduledRun('07:00', [], new Date('2026-01-04T17:30:00.000Z'))
    ).toBe('Mon, Jan 5 at 07:00 WIB');
  });

  it('rolls over to the next day at the target WIB time', () => {
    expect(
      computeNextScheduledRun('07:00', [], wibInstant(2026, 1, 5, 7, 0))
    ).toBe('Tue, Jan 6 at 07:00 WIB');
  });

  it('rolls over to the next day after the target WIB time', () => {
    expect(
      computeNextScheduledRun('07:00', [], wibInstant(2026, 1, 5, 18, 30))
    ).toBe('Tue, Jan 6 at 07:00 WIB');
  });

  it('skips today when it is an off day, even before the target time', () => {
    expect(
      computeNextScheduledRun('07:00', ['monday'], wibInstant(2026, 1, 5, 6, 0))
    ).toBe('Tue, Jan 6 at 07:00 WIB');
  });

  it('skips weekend off days to the next working day', () => {
    expect(
      computeNextScheduledRun(
        '07:00',
        ['saturday', 'sunday'],
        wibInstant(2026, 1, 9, 8, 0)
      )
    ).toBe('Mon, Jan 12 at 07:00 WIB');
  });

  it('returns the fallback when every day is an off day', () => {
    expect(
      computeNextScheduledRun(
        '07:00',
        ALL_WEEKDAYS,
        wibInstant(2026, 1, 5, 6, 0)
      )
    ).toBe('No working days scheduled');
  });
});
