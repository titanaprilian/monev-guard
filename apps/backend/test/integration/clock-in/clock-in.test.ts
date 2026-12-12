import { beforeAll, describe, expect, it, vi } from 'vitest';
import { and, eq } from 'drizzle-orm';
import {
  MagangHubApiError,
  type AutoClockInRunner,
  type ClockInService,
  type GuardConfig,
  type MagangHubAttendance,
} from '@repo/contracts';
import { clockInLogs, logRotationEntries } from '@repo/db';
import { createClockInService } from '../../../src/modules/clock-in';
import type { MagangHubBaseClient } from '../../../src/modules/maganghub';
import type { SiapkerjaMonevAccessProvider } from '../../../src/modules/siapkerja';
import type { App } from '../../utils/app';
import { buildApp, request } from '../../utils/app';
import { authHeaders, registerUser } from '../../utils/auth';
import { db } from '../../utils/db';

const TODAY = '2026-12-11';
const ATTENDANCE: MagangHubAttendance = {
  id: 'monev-attendance-1',
  date: TODAY,
  status: 'PRESENT',
  createdAt: `${TODAY}T01:00:00.000Z`,
  approvalStatus: 'SUBMITTED',
  reviewedAt: null,
  leaveReason: null,
  latitude: -6.2,
  longitude: 106.8,
};
const CONFIG: GuardConfig = {
  autoAbsen: false,
  clockInTime: '17:00',
  offDays: ['saturday', 'sunday'],
  skipNationalHolidays: false,
  location: 'Office Jakarta',
  latitude: -6.2,
  longitude: 106.8,
  siapkerjaConnected: true,
  locationFromProfile: false,
};

function createClockInHarness(
  input: {
    config?: GuardConfig;
    submitError?: Error;
    holidayError?: Error;
  } = {}
) {
  let submittedAttendance: MagangHubAttendance | null = null;
  const submitAttendanceWithDailyLog = vi.fn(async () => {
    if (input.submitError) throw input.submitError;
    submittedAttendance = ATTENDANCE;
    return ATTENDANCE;
  });
  const getAttendances = vi.fn(async () => ({
    items: submittedAttendance ? [submittedAttendance] : [],
    meta: {
      page: 1,
      limit: 100,
      total: submittedAttendance ? 1 : 0,
      totalPages: 1,
    },
  }));
  const listAllHolidays = input.holidayError
    ? vi.fn().mockRejectedValue(input.holidayError)
    : vi.fn().mockResolvedValue([]);
  const magangHub = {
    getSystemTime: vi.fn().mockResolvedValue({
      serverTime: `${TODAY}T08:00:00+07:00`,
      timezone: 'Asia/Jakarta',
      date: TODAY,
    }),
    getAttendances,
    listAllHolidays,
    submitAttendanceWithDailyLog,
  } as unknown as MagangHubBaseClient;
  const siapkerja = {
    withMonevAccess: vi.fn(async (_userId, run) =>
      run({
        kind: 'ready',
        accessToken: 'short-lived-token',
        participantId: 'participant-1',
      })
    ),
  } as SiapkerjaMonevAccessProvider;
  const service: ClockInService & AutoClockInRunner = createClockInService(db, {
    guard: { getConfig: vi.fn().mockResolvedValue(input.config ?? CONFIG) },
    magangHub,
    siapkerja,
  });

  return { service, submitAttendanceWithDailyLog, getAttendances };
}

async function createTestApp(
  input: Parameters<typeof createClockInHarness>[0] = {}
) {
  const harness = createClockInHarness(input);
  const app = await buildApp({ clockIn: harness.service });
  return { ...harness, app };
}

async function addQueueEntry(userId: string, id = 'entry-1') {
  await db.insert(logRotationEntries).values({
    id,
    userId,
    activityLog: 'Completed the planned work and documented the result.',
    lessonLearned: 'Validated the changes against the acceptance criteria.',
    obstacles: 'No unexpected blockers were found during implementation.',
    position: 1,
    used: false,
    usedAt: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  });
}

async function queueEntry(userId: string, entryId = 'entry-1') {
  const [entry] = await db
    .select()
    .from(logRotationEntries)
    .where(
      and(
        eq(logRotationEntries.userId, userId),
        eq(logRotationEntries.id, entryId)
      )
    );
  return entry;
}

async function auditRows(userId: string) {
  return db.select().from(clockInLogs).where(eq(clockInLogs.userId, userId));
}

describe('clock-in endpoints', () => {
  let app: App;

  beforeAll(async () => {
    app = await buildApp({ clockIn: createClockInHarness().service });
  });

  it('serves a live preview only to user-role accounts', async () => {
    const user = await registerUser(app);
    await addQueueEntry(user.user.id);
    const preview = await request(app, {
      method: 'POST',
      path: '/clock-in/dry-run',
      headers: authHeaders(user.accessToken),
      body: {},
    });
    const admin = await registerUser(app, { role: 'admin' });
    const forbidden = await request(app, {
      method: 'POST',
      path: '/clock-in/dry-run',
      headers: authHeaders(admin.accessToken),
      body: {},
    });
    const anonymous = await request(app, {
      method: 'POST',
      path: '/clock-in/dry-run',
      body: {},
    });

    expect(preview.status).toBe(200);
    expect(preview.body).toMatchObject({
      data: {
        date: TODAY,
        state: 'ready',
        location: { name: 'Office Jakarta', latitude: -6.2, longitude: 106.8 },
        selectedEntryId: 'entry-1',
      },
    });
    expect(forbidden.status).toBe(403);
    expect(anonymous.status).toBe(401);
  });

  it('records a guard skip, then allows an explicit override and consumes the selected entry after success', async () => {
    const { app, submitAttendanceWithDailyLog } = await createTestApp({
      config: { ...CONFIG, offDays: ['friday'] },
    });
    const user = await registerUser(app);
    await addQueueEntry(user.user.id);

    const skipped = await request(app, {
      method: 'POST',
      path: '/clock-in',
      headers: authHeaders(user.accessToken),
      body: { logRotationEntryId: 'entry-1' },
    });
    expect(skipped.status).toBe(200);
    expect(skipped.body).toMatchObject({
      data: { outcome: 'skipped', log: { reason: 'off_day' } },
    });
    expect((await queueEntry(user.user.id))?.used).toBe(false);

    const completed = await request(app, {
      method: 'POST',
      path: '/clock-in',
      headers: authHeaders(user.accessToken),
      body: { force: true, logRotationEntryId: 'entry-1' },
    });

    expect(completed.body).toMatchObject({
      data: {
        outcome: 'succeeded',
        log: {
          mode: 'override',
          outcome: 'succeeded',
          logRotationEntryId: 'entry-1',
          monevAttendanceId: ATTENDANCE.id,
        },
      },
    });
    expect(submitAttendanceWithDailyLog).toHaveBeenCalledWith(
      'short-lived-token',
      {
        date: TODAY,
        latitude: -6.2,
        longitude: 106.8,
        location: 'Office Jakarta',
        activityLog: expect.stringContaining('planned work'),
        lessonLearned: expect.stringContaining('acceptance criteria'),
        obstacles: expect.stringContaining('blockers'),
      }
    );
    expect((await queueEntry(user.user.id))?.used).toBe(true);
    expect(await auditRows(user.user.id)).toHaveLength(2);
  });

  it.each([
    [
      '409',
      new MagangHubApiError('already exists', { statusCode: 409 }),
      'skipped',
    ],
    [
      'upstream failure',
      new MagangHubApiError('service unavailable', { statusCode: 503 }),
      'failed',
    ],
  ] as const)(
    'leaves the queue unused and records a %s submission outcome',
    async (_label, submitError, expectedOutcome) => {
      const { app } = await createTestApp({ submitError });
      const user = await registerUser(app);
      await addQueueEntry(user.user.id);

      const response = await request(app, {
        method: 'POST',
        path: '/clock-in',
        headers: authHeaders(user.accessToken),
        body: {},
      });

      expect(response.status).toBe(200);
      expect(response.body).toMatchObject({
        data: { outcome: expectedOutcome, log: { outcome: expectedOutcome } },
      });
      expect((await queueEntry(user.user.id))?.used).toBe(false);
      expect(await auditRows(user.user.id)).toHaveLength(1);
    }
  );

  it('runs the auto clock-in for a user and exposes its auto row from the logs endpoint', async () => {
    const { app, service } = await createTestApp();
    const user = await registerUser(app);
    await addQueueEntry(user.user.id);

    const result = await service.run(user.user.id);

    expect(result).toMatchObject({
      kind: 'logged',
      outcome: 'succeeded',
      log: {
        mode: 'auto',
        outcome: 'succeeded',
        reason: null,
        logRotationEntryId: 'entry-1',
        monevAttendanceId: ATTENDANCE.id,
      },
    });
    expect((await queueEntry(user.user.id))?.used).toBe(true);

    const logs = await request(app, {
      path: '/clock-in/logs',
      headers: authHeaders(user.accessToken),
    });
    expect(logs.status).toBe(200);
    expect(logs.body).toMatchObject({
      data: [
        {
          mode: 'auto',
          outcome: 'succeeded',
          reason: null,
          logRotationEntryId: 'entry-1',
          monevAttendanceId: ATTENDANCE.id,
        },
      ],
    });
  });

  it('does not submit twice when two requests race for the same user and day', async () => {
    const { app, submitAttendanceWithDailyLog } = await createTestApp();
    const user = await registerUser(app);
    await addQueueEntry(user.user.id);
    const submit = () =>
      request(app, {
        method: 'POST',
        path: '/clock-in',
        headers: authHeaders(user.accessToken),
        body: {},
      });

    const results = await Promise.all([submit(), submit()]);

    expect(submitAttendanceWithDailyLog).toHaveBeenCalledTimes(1);
    expect(
      results
        .map(
          (result) =>
            (result.body as { data: { outcome: string } }).data.outcome
        )
        .sort()
    ).toEqual(['skipped', 'succeeded']);
    expect((await queueEntry(user.user.id))?.used).toBe(true);
    expect(await auditRows(user.user.id)).toHaveLength(2);
  });
});
