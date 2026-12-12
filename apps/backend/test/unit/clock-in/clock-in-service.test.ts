import { describe, expect, it, vi } from 'vitest';
import {
  ClockInUpstreamError,
  InvalidSiapkerjaCredentialsError,
  MagangHubApiError,
  SiapkerjaNotConnectedError,
  type GuardConfig,
} from '@repo/contracts';
import {
  clockInLogs,
  logRotationEntries,
  type ClockInLogRow,
  type DbClient,
  type LogRotationEntryRow,
} from '@repo/db';
import { createClockInService } from '../../../src/modules/clock-in';
import type { MagangHubBaseClient } from '../../../src/modules/maganghub';
import type { SiapkerjaMonevAccessProvider } from '../../../src/modules/siapkerja';

const TODAY = '2026-12-11';
const CONFIG: GuardConfig = {
  autoAbsen: false,
  clockInTime: '17:00',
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
  submitError?: Error;
  existingAttendance?: boolean;
  accessKind?: 'ready' | 'unconfigured';
  accessError?: Error;
  systemDate?: string;
}) {
  const entries = (input.entries ?? [QUEUED_ENTRY]).map((entry) => ({
    ...entry,
  }));
  const logs: ClockInLogRow[] = [];

  function query(rows: unknown[]) {
    const result = Promise.resolve(rows) as Promise<unknown[]> & {
      limit: (count: number) => Promise<unknown[]>;
    };
    result.limit = async (count) => rows.slice(0, count);
    return result;
  }

  const transaction = vi.fn(async (run: (tx: unknown) => Promise<unknown>) =>
    run(tx)
  );
  const select = () => ({
    from: (table: unknown) => ({
      where: () => ({
        orderBy: () =>
          query(
            table === logRotationEntries
              ? entries.filter((entry) => !entry.used)
              : table === clockInLogs
                ? logs
                : []
          ),
      }),
    }),
  });
  const tx = {
    execute: vi.fn().mockResolvedValue(undefined),
    select,
    insert: vi.fn((table: unknown) => ({
      values: (value: Record<string, unknown>) => ({
        returning: async () => {
          if (table !== clockInLogs) return [];
          logs.push(value as unknown as ClockInLogRow);
          return [value];
        },
      }),
    })),
    update: vi.fn((table: unknown) => ({
      set: (changes: Partial<LogRotationEntryRow>) => ({
        where: () => ({
          returning: async () => {
            if (table !== logRotationEntries) return [];
            const entry = entries.find(
              (row) => row.id === 'entry-1' && !row.used
            );
            if (!entry) return [];
            Object.assign(entry, changes);
            return [{ id: entry.id }];
          },
        }),
      }),
    })),
  };
  const db = {
    select,
    transaction,
  } as unknown as DbClient;
  const guard = {
    getConfig: vi.fn().mockResolvedValue(input.config ?? CONFIG),
  };
  const magangHub = {
    getSystemTime: vi.fn().mockResolvedValue({
      serverTime: `${input.systemDate ?? TODAY}T08:00:00+07:00`,
      timezone: 'Asia/Jakarta',
      date: input.systemDate ?? TODAY,
    }),
    getAttendances: vi.fn().mockResolvedValue({
      items: input.existingAttendance
        ? [{ id: 'existing-attendance', date: TODAY }]
        : [],
      meta: {},
    }),
    listAllHolidays: input.holidayError
      ? vi.fn().mockRejectedValue(input.holidayError)
      : vi.fn().mockResolvedValue(input.holidays ?? []),
    submitAttendanceWithDailyLog: vi.fn(async () => {
      if (input.submitError) throw input.submitError;
      return { id: 'attendance-1' };
    }),
  } as unknown as Pick<
    MagangHubBaseClient,
    | 'getSystemTime'
    | 'getAttendances'
    | 'listAllHolidays'
    | 'submitAttendanceWithDailyLog'
  >;
  const siapkerja = {
    withMonevAccess: vi.fn(async (_userId, run) => {
      if (input.accessError) throw input.accessError;
      return run(
        input.accessKind === 'unconfigured'
          ? { kind: 'unconfigured' }
          : {
              kind: 'ready',
              accessToken: 'short-lived-token',
              participantId: 'participant-1',
            }
      );
    }),
  } as SiapkerjaMonevAccessProvider;

  return {
    service: createClockInService(db, { guard, magangHub, siapkerja }),
    entries,
    logs,
    tx,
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

  it('reports the queue-empty and already-clocked-in states', async () => {
    const empty = createHarness({ entries: [] });
    const alreadyClockedIn = createHarness({ existingAttendance: true });

    await expect(empty.service.dryRun('user-1')).resolves.toMatchObject({
      state: 'queue_empty',
      selectedEntryId: null,
    });
    await expect(
      alreadyClockedIn.service.dryRun('user-1')
    ).resolves.toMatchObject({
      state: 'already_clocked_in',
      attendanceId: 'existing-attendance',
    });
  });

  it('reports holiday guards and unconfigured Monev access', async () => {
    const holiday = createHarness({
      holidays: [
        {
          id: 'holiday-1',
          date: TODAY,
          name: 'National Holiday',
          type: 'national',
          isNational: true,
        },
      ],
    });
    const unconfigured = createHarness({ accessKind: 'unconfigured' });

    await expect(holiday.service.dryRun('user-1')).resolves.toMatchObject({
      state: 'guarded',
      guard: { status: 'blocked', reason: 'national_holiday' },
    });
    await expect(unconfigured.service.dryRun('user-1')).resolves.toMatchObject({
      state: 'unconfigured',
    });
  });

  it('rejects an invalid Monev date as an upstream error', async () => {
    const { service } = createHarness({ systemDate: 'not-a-date' });

    await expect(service.dryRun('user-1')).rejects.toBeInstanceOf(
      ClockInUpstreamError
    );
  });
});

describe('ClockInService execution', () => {
  it('submits attendance, consumes the queue entry, and records a success audit', async () => {
    const { service, entries, logs, tx, magangHub } = createHarness({});

    const result = await service.execute('user-1');

    expect(result).toMatchObject({
      outcome: 'succeeded',
      log: {
        mode: 'manual',
        outcome: 'succeeded',
        logRotationEntryId: 'entry-1',
        monevAttendanceId: 'attendance-1',
      },
    });
    expect(magangHub.submitAttendanceWithDailyLog).toHaveBeenCalledWith(
      'short-lived-token',
      expect.objectContaining({
        date: TODAY,
        location: 'Office Jakarta',
        activityLog: QUEUED_ENTRY.activityLog,
      })
    );
    expect(entries[0]).toMatchObject({ used: true, usedAt: expect.any(Date) });
    expect(logs).toHaveLength(1);
    expect(tx.execute).toHaveBeenCalledTimes(1);
  });

  it('records a guard skip without submitting or consuming the queue', async () => {
    const { service, entries, logs, magangHub } = createHarness({
      config: { ...CONFIG, offDays: ['friday'] },
    });

    await expect(service.execute('user-1')).resolves.toMatchObject({
      outcome: 'skipped',
      log: { mode: 'manual', reason: 'off_day' },
    });
    expect(magangHub.submitAttendanceWithDailyLog).not.toHaveBeenCalled();
    expect(entries[0]?.used).toBe(false);
    expect(logs).toHaveLength(1);
  });

  it('does not override existing attendance even when force is requested', async () => {
    const { service, magangHub } = createHarness({ existingAttendance: true });

    await expect(
      service.execute('user-1', { force: true })
    ).resolves.toMatchObject({
      outcome: 'skipped',
      log: { mode: 'override', reason: 'already_clocked_in' },
    });
    expect(magangHub.submitAttendanceWithDailyLog).not.toHaveBeenCalled();
  });

  it.each([
    [
      '409 conflict',
      new MagangHubApiError('already exists', { statusCode: 409 }),
      'skipped',
    ],
    [
      'upstream error',
      new MagangHubApiError('service unavailable', { statusCode: 503 }),
      'failed',
    ],
  ] as const)(
    'leaves the queue available and audits a %s',
    async (_label, submitError, outcome) => {
      const { service, entries, logs } = createHarness({ submitError });

      await expect(service.execute('user-1')).resolves.toMatchObject({
        outcome,
        log: { outcome },
      });
      expect(entries[0]?.used).toBe(false);
      expect(logs).toHaveLength(1);
    }
  );

  it('skips execution when Monev is unconfigured or the queue is empty', async () => {
    const unconfigured = createHarness({ accessKind: 'unconfigured' });
    const empty = createHarness({ entries: [] });

    await expect(unconfigured.service.execute('user-1')).resolves.toMatchObject(
      {
        outcome: 'skipped',
        log: { reason: 'monev_not_configured' },
      }
    );
    await expect(empty.service.execute('user-1')).resolves.toMatchObject({
      outcome: 'skipped',
      log: { reason: 'queue_empty' },
    });
  });

  it('records an upstream evaluation failure without queue consumption', async () => {
    const { service, entries, logs, magangHub } = createHarness({
      systemDate: 'not-a-date',
    });

    await expect(service.execute('user-1')).resolves.toMatchObject({
      outcome: 'failed',
      log: { reason: 'monev_unavailable' },
    });
    expect(magangHub.submitAttendanceWithDailyLog).not.toHaveBeenCalled();
    expect(entries[0]?.used).toBe(false);
    expect(logs).toHaveLength(1);
  });

  it('records expired SiapKerja credentials as a failed auth log', async () => {
    const { service, entries, logs } = createHarness({
      accessError: new InvalidSiapkerjaCredentialsError(),
    });

    await expect(service.execute('user-1')).resolves.toMatchObject({
      outcome: 'failed',
      log: { mode: 'manual', reason: 'siapkerja_auth_failed' },
    });
    expect(entries[0]?.used).toBe(false);
    expect(logs).toHaveLength(1);
  });

  it('lists recent execution audit entries', async () => {
    const { service } = createHarness({
      config: { ...CONFIG, offDays: ['friday'] },
    });
    await service.execute('user-1');

    await expect(service.listLogs('user-1')).resolves.toMatchObject([
      { mode: 'manual', outcome: 'skipped', reason: 'off_day' },
    ]);
  });
});

describe('ClockInService auto runner', () => {
  it('submits attendance, consumes the queue entry, and records one auto success', async () => {
    const { service, entries, logs, tx, magangHub } = createHarness({});

    const result = await service.run('user-1');

    expect(result).toMatchObject({
      kind: 'logged',
      outcome: 'succeeded',
      log: {
        mode: 'auto',
        outcome: 'succeeded',
        reason: null,
        logRotationEntryId: 'entry-1',
        monevAttendanceId: 'attendance-1',
      },
    });
    expect(entries[0]).toMatchObject({ used: true, usedAt: expect.any(Date) });
    expect(logs).toHaveLength(1);
    expect(tx.execute).toHaveBeenCalledTimes(1);
    expect(magangHub.submitAttendanceWithDailyLog).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['off_day', { config: { ...CONFIG, offDays: ['friday'] } }],
    [
      'national_holiday',
      {
        holidays: [
          {
            id: 'holiday-1',
            date: TODAY,
            name: 'National Holiday',
            type: 'national',
            isNational: true,
          },
        ],
      },
    ],
    ['already_clocked_in', { existingAttendance: true }],
  ] as Array<[string, Parameters<typeof createHarness>[0]]>)(
    'settles auto %s with exactly one skipped row and an untouched queue',
    async (reason, options) => {
      const { service, entries, logs } = createHarness(options);

      await expect(service.run('user-1')).resolves.toMatchObject({
        kind: 'logged',
        outcome: 'skipped',
        log: { mode: 'auto', outcome: 'skipped', reason },
      });
      expect(entries[0]?.used).toBe(false);
      expect(logs).toHaveLength(1);
    }
  );

  it.each([
    ['queue_empty', { entries: [] }],
    ['location_missing', { config: { ...CONFIG, location: null } }],
    ['monev_not_configured', { accessKind: 'unconfigured' }],
    [
      'siapkerja_not_connected',
      { accessError: new SiapkerjaNotConnectedError() },
    ],
    [
      'siapkerja_auth_failed',
      { accessError: new InvalidSiapkerjaCredentialsError() },
    ],
  ] as Array<[string, Parameters<typeof createHarness>[0]]>)(
    'records auto %s as one failed row without throwing',
    async (reason, options) => {
      const { service, entries, logs } = createHarness(options);

      await expect(service.run('user-1')).resolves.toMatchObject({
        kind: 'logged',
        outcome: 'failed',
        log: { mode: 'auto', outcome: 'failed', reason },
      });
      expect(entries[0]?.used ?? false).toBe(false);
      expect(logs).toHaveLength(1);
    }
  );

  it('returns a retry without a row for a transient evaluation failure', async () => {
    const { service, entries, logs } = createHarness({
      systemDate: 'not-a-date',
    });

    await expect(service.run('user-1')).resolves.toMatchObject({
      kind: 'retry',
      reason: 'monev_unavailable',
      date: expect.any(String),
    });
    expect(entries[0]?.used).toBe(false);
    expect(logs).toHaveLength(0);
  });

  it('returns a retry without a row when submission fails with a 503', async () => {
    const { service, entries, logs } = createHarness({
      submitError: new MagangHubApiError('service unavailable', {
        statusCode: 503,
      }),
    });

    await expect(service.run('user-1')).resolves.toMatchObject({
      kind: 'retry',
      reason: 'submission_failed',
      date: TODAY,
    });
    expect(entries[0]?.used).toBe(false);
    expect(logs).toHaveLength(0);
  });

  it('records a permanent submission rejection as one failed row', async () => {
    const { service, entries, logs } = createHarness({
      submitError: new MagangHubApiError('rejected', { statusCode: 400 }),
    });

    await expect(service.run('user-1')).resolves.toMatchObject({
      kind: 'logged',
      outcome: 'failed',
      log: {
        mode: 'auto',
        outcome: 'failed',
        reason: 'submission_failed',
      },
    });
    expect(entries[0]?.used).toBe(false);
    expect(logs).toHaveLength(1);
  });

  it('settles a 409 conflict as already clocked in without consuming the queue', async () => {
    const { service, entries, logs } = createHarness({
      submitError: new MagangHubApiError('already exists', { statusCode: 409 }),
    });

    await expect(service.run('user-1')).resolves.toMatchObject({
      kind: 'logged',
      outcome: 'skipped',
      log: {
        mode: 'auto',
        outcome: 'skipped',
        reason: 'already_clocked_in',
      },
    });
    expect(entries[0]?.used).toBe(false);
    expect(logs).toHaveLength(1);
  });

  it('returns auto rows from listLogs', async () => {
    const { service } = createHarness({});

    await service.run('user-1');

    await expect(service.listLogs('user-1')).resolves.toMatchObject([
      { mode: 'auto', outcome: 'succeeded' },
    ]);
  });
});
