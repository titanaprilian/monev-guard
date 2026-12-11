import { describe, expect, it, vi } from 'vitest';
import type { DbClient, LogRotationEntryRow } from '@repo/db';
import type { GuardConfig } from '@repo/contracts';
import { createClockInService } from '../../../src/modules/clock-in';
import type { MagangHubBaseClient } from '../../../src/modules/maganghub';
import type { SiapkerjaMonevAccessProvider } from '../../../src/modules/siapkerja';

const TODAY = '2026-12-11';
const CONFIG: GuardConfig = {
  autoAbsen: false,
  clockInTime: '08:00',
  offDays: ['saturday', 'sunday'],
  skipNationalHolidays: true,
  location: 'Office Jakarta',
  latitude: -6.2,
  longitude: 106.8,
  siapkerjaConnected: true,
  locationFromProfile: false,
};
const QUEUED_ENTRY: LogRotationEntryRow = {
  id: 'entry-1',
  userId: 'user-1',
  activityLog: 'Completed the planned work',
  lessonLearned: 'Reviewed the implementation carefully',
  obstacles: 'No unexpected obstacles were encountered',
  position: 1,
  used: false,
  usedAt: null,
  createdAt: new Date('2026-12-10T10:00:00.000Z'),
  updatedAt: new Date('2026-12-10T10:00:00.000Z'),
};

function createHarness(input: {
  config?: GuardConfig;
  entries?: LogRotationEntryRow[];
  holidays?: Awaited<ReturnType<MagangHubBaseClient['listAllHolidays']>>;
  holidayError?: Error;
}) {
  const entries = input.entries ?? [QUEUED_ENTRY];
  const db = {
    select: () => ({
      from: () => ({
        where: () => ({
          orderBy: async () => entries,
        }),
      }),
    }),
  } as unknown as DbClient;
  const guard = {
    getConfig: vi.fn().mockResolvedValue(input.config ?? CONFIG),
  };
  const magangHub = {
    getSystemTime: vi.fn().mockResolvedValue({
      serverTime: `${TODAY}T08:00:00+07:00`,
      timezone: 'Asia/Jakarta',
      date: TODAY,
    }),
    getAttendances: vi.fn().mockResolvedValue({ items: [], meta: {} }),
    listAllHolidays: input.holidayError
      ? vi.fn().mockRejectedValue(input.holidayError)
      : vi.fn().mockResolvedValue(input.holidays ?? []),
    submitAttendanceWithDailyLog: vi.fn(),
  } as unknown as Pick<
    MagangHubBaseClient,
    | 'getSystemTime'
    | 'getAttendances'
    | 'listAllHolidays'
    | 'submitAttendanceWithDailyLog'
  >;
  const siapkerja = {
    withMonevAccess: vi.fn(async (_userId, run) =>
      run({
        kind: 'ready',
        accessToken: 'short-lived-token',
        participantId: 'participant-1',
      })
    ),
  } as SiapkerjaMonevAccessProvider;

  return {
    service: createClockInService(db, { guard, magangHub, siapkerja }),
    magangHub,
  };
}

describe('ClockInService dry run', () => {
  it('previews the resolved location and first queued entry, failing open on holiday API errors', async () => {
    const { service } = createHarness({
      holidayError: new Error('holiday endpoint unavailable'),
    });

    await expect(service.dryRun('user-1')).resolves.toMatchObject({
      date: TODAY,
      state: 'ready',
      guard: { status: 'allowed' },
      location: {
        name: 'Office Jakarta',
        latitude: -6.2,
        longitude: 106.8,
        fromProfile: false,
      },
      queuedEntries: [{ id: 'entry-1', position: 1 }],
      selectedEntryId: 'entry-1',
      holidayWarning: expect.stringContaining('Could not check'),
    });
  });

  it('marks an off-day as guarded without dropping the queued preview', async () => {
    const { service } = createHarness({
      config: { ...CONFIG, offDays: ['friday'] },
      holidays: [],
    });

    await expect(service.dryRun('user-1')).resolves.toMatchObject({
      state: 'guarded',
      guard: { status: 'blocked', reason: 'off_day', holiday: null },
      queuedEntries: [{ id: 'entry-1' }],
      selectedEntryId: 'entry-1',
    });
  });
});
