import { randomUUID } from 'node:crypto';
import { and, eq } from 'drizzle-orm';
import { describe, expect, it, vi } from 'vitest';
import type {
  AutoClockInResult,
  AutoClockInRunner,
  ClockInOutcome,
} from '@repo/contracts';
import {
  autoAbsenRetryStates,
  clockInLogs,
  createDbClient,
  guardConfigs,
  users,
} from '@repo/db';
import { createAutoAbsenScheduler } from '@/modules/auto-absen-scheduler';
import { db } from '../../utils/db';

async function addUser(
  userId: string,
  clockInTime = '17:00',
  autoAbsen = true
) {
  const createdAt = new Date('2026-12-13T00:00:00.000Z');
  await db.insert(users).values({
    id: userId,
    name: 'Auto Absen User',
    email: `auto-${userId}@example.com`,
    passwordHash: 'test-hash',
    createdAt,
  });
  await db.insert(guardConfigs).values({
    userId,
    autoAbsen,
    clockInTime,
    createdAt,
    updatedAt: createdAt,
  });
}

async function addRetryState(input: {
  userId: string;
  date: string;
  attemptsCompleted: number;
  scheduledAt: Date;
  nextAttemptAt: Date;
}) {
  await db.insert(autoAbsenRetryStates).values(input);
}

async function logAutoResult(
  userId: string,
  date: string,
  outcome: ClockInOutcome,
  reason: string | null
): Promise<AutoClockInResult> {
  const log = {
    id: randomUUID(),
    userId,
    date,
    mode: 'auto' as const,
    outcome,
    reason,
    logRotationEntryId: null,
    monevAttendanceId: null,
    createdAt: new Date(`${date}T10:00:00.000Z`),
  };
  await db.insert(clockInLogs).values(log);
  return { kind: 'logged', outcome, log };
}

function createRunner() {
  return {
    run: vi.fn<AutoClockInRunner['run']>().mockResolvedValue({
      kind: 'retry',
      reason: 'monev_unavailable',
      date: '2026-12-13',
    }),
  };
}

describe('auto-absen scheduler', () => {
  it('runs an enabled user at the configured Jakarta clock-in time', async () => {
    const userId = randomUUID();
    const disabledUserId = randomUUID();
    const now = new Date('2026-12-13T09:59:00.000Z');
    const runner = createRunner();

    await addUser(userId);
    await addUser(disabledUserId, '17:00', false);

    const scheduler = createAutoAbsenScheduler({ db, runner });

    await scheduler.tick(now);
    expect(runner.run).not.toHaveBeenCalled();

    await scheduler.tick(new Date('2026-12-13T10:00:00.000Z'));
    expect(runner.run).toHaveBeenCalledExactlyOnceWith(userId);
  });

  it('catches up after startup when the configured time has already passed', async () => {
    const userId = randomUUID();
    const runner = createRunner();
    await addUser(userId, '17:00');
    await db.insert(clockInLogs).values([
      {
        id: randomUUID(),
        userId,
        date: '2026-12-12',
        mode: 'auto',
        outcome: 'succeeded',
        reason: null,
        logRotationEntryId: null,
        monevAttendanceId: null,
        createdAt: new Date('2026-12-12T10:00:00.000Z'),
      },
      {
        id: randomUUID(),
        userId,
        date: '2026-12-13',
        mode: 'manual',
        outcome: 'succeeded',
        reason: null,
        logRotationEntryId: null,
        monevAttendanceId: null,
        createdAt: new Date('2026-12-13T09:00:00.000Z'),
      },
    ]);

    const scheduler = createAutoAbsenScheduler({ db, runner });
    await scheduler.tick(new Date('2026-12-13T10:01:00.000Z'));

    expect(runner.run).toHaveBeenCalledExactlyOnceWith(userId);
  });

  it.each(['succeeded', 'skipped', 'failed'] as const)(
    'suppresses a user with an auto %s log for today after schedule edits',
    async (outcome) => {
      const userId = randomUUID();
      const runner = createRunner();
      await addUser(userId, '17:00');
      await db.insert(clockInLogs).values({
        id: randomUUID(),
        userId,
        date: '2026-12-13',
        mode: 'auto',
        outcome,
        reason: outcome === 'succeeded' ? null : 'submission_failed',
        logRotationEntryId: null,
        monevAttendanceId: null,
        createdAt: new Date('2026-12-13T16:00:00.000Z'),
      });
      await db
        .update(guardConfigs)
        .set({ clockInTime: '23:00' })
        .where(eq(guardConfigs.userId, userId));

      const scheduler = createAutoAbsenScheduler({ db, runner });
      await scheduler.tick(new Date('2026-12-13T16:01:00.000Z'));

      expect(runner.run).not.toHaveBeenCalled();
    }
  );

  it('continues with later users when one runner call throws', async () => {
    const firstUserId = 'auto-scheduler-a-fails';
    const secondUserId = 'auto-scheduler-b-succeeds';
    await addUser(firstUserId);
    await addUser(secondUserId);
    const runner = createRunner();
    runner.run.mockImplementation(async (userId) => {
      if (userId === firstUserId) throw new Error('temporary user failure');
      return {
        kind: 'retry',
        reason: 'monev_unavailable',
        date: '2026-12-13',
      };
    });
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    try {
      const scheduler = createAutoAbsenScheduler({ db, runner });
      await scheduler.tick(new Date('2026-12-13T10:00:00.000Z'));
      await scheduler.tick(new Date('2026-12-13T10:01:00.000Z'));
    } finally {
      errorSpy.mockRestore();
    }

    expect(runner.run).toHaveBeenCalledTimes(2);
    expect(runner.run).toHaveBeenNthCalledWith(1, firstUserId);
    expect(runner.run).toHaveBeenNthCalledWith(2, secondUserId);
  });

  it('ticks immediately and every 60 seconds until stopped', async () => {
    const userId = randomUUID();
    await addUser(userId);
    const runner = createRunner();
    let signalSecondAttempt!: () => void;
    const secondAttempt = new Promise<void>((resolve) => {
      signalSecondAttempt = resolve;
    });
    let attempts = 0;
    runner.run.mockImplementation(async () => {
      attempts += 1;
      if (attempts === 2) signalSecondAttempt();
      return {
        kind: 'retry',
        reason: 'monev_unavailable',
        date: '2026-12-13',
      };
    });
    const now = new Date('2026-12-13T10:00:00.000Z');
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
    vi.setSystemTime(now);
    const scheduler = createAutoAbsenScheduler({ db, runner });

    try {
      scheduler.start();
      await scheduler.tick(now);
      expect(runner.run).toHaveBeenCalledTimes(1);

      await vi.advanceTimersByTimeAsync(60_000);
      await scheduler.tick(new Date('2026-12-13T10:01:00.000Z'));
      expect(runner.run).toHaveBeenCalledTimes(1);
      await vi.advanceTimersByTimeAsync(19 * 60_000);
      await vi.advanceTimersByTimeAsync(60_000);
      await secondAttempt;
      expect(runner.run).toHaveBeenCalledTimes(2);

      await scheduler.stop();
      await vi.advanceTimersByTimeAsync(60_000);
      expect(runner.run).toHaveBeenCalledTimes(2);
    } finally {
      await scheduler.stop();
      vi.useRealTimers();
    }
  });

  it('stores retry due times and writes only one exhaustion audit row', async () => {
    const userId = randomUUID();
    await addUser(userId, '23:00');
    const runner = createRunner();
    const scheduler = createAutoAbsenScheduler({ db, runner });

    await scheduler.tick(new Date('2026-12-13T16:00:00.000Z'));
    let [state] = await db
      .select()
      .from(autoAbsenRetryStates)
      .where(eq(autoAbsenRetryStates.userId, userId));
    expect(state).toMatchObject({
      date: '2026-12-13',
      attemptsCompleted: 1,
      scheduledAt: new Date('2026-12-13T16:00:00.000Z'),
      nextAttemptAt: new Date('2026-12-13T16:20:00.000Z'),
    });
    expect(await db.select().from(clockInLogs)).toHaveLength(0);

    await scheduler.tick(new Date('2026-12-13T16:19:00.000Z'));
    expect(runner.run).toHaveBeenCalledTimes(1);
    await scheduler.tick(new Date('2026-12-13T16:20:00.000Z'));
    expect(runner.run).toHaveBeenCalledTimes(2);
    [state] = await db
      .select()
      .from(autoAbsenRetryStates)
      .where(eq(autoAbsenRetryStates.userId, userId));
    expect(state).toMatchObject({
      attemptsCompleted: 2,
      scheduledAt: new Date('2026-12-13T16:00:00.000Z'),
      nextAttemptAt: new Date('2026-12-13T16:40:00.000Z'),
    });
    expect(await db.select().from(clockInLogs)).toHaveLength(0);

    await scheduler.tick(new Date('2026-12-13T16:39:00.000Z'));
    expect(runner.run).toHaveBeenCalledTimes(2);
    await scheduler.tick(new Date('2026-12-13T16:40:00.000Z'));

    const logs = await db
      .select()
      .from(clockInLogs)
      .where(
        and(eq(clockInLogs.userId, userId), eq(clockInLogs.date, '2026-12-13'))
      );
    expect(logs).toHaveLength(1);
    expect(logs[0]).toMatchObject({
      mode: 'auto',
      outcome: 'failed',
      reason: 'monev_unavailable',
    });
    expect(
      await db
        .select()
        .from(autoAbsenRetryStates)
        .where(eq(autoAbsenRetryStates.userId, userId))
    ).toHaveLength(0);

    await scheduler.tick(new Date('2026-12-13T16:41:00.000Z'));
    expect(runner.run).toHaveBeenCalledTimes(3);
  });

  it('does not bunch missed retry slots after a late first attempt', async () => {
    const userId = randomUUID();
    await addUser(userId, '23:00');
    const runner = createRunner();
    const scheduler = createAutoAbsenScheduler({ db, runner });

    await scheduler.tick(new Date('2026-12-13T16:25:00.000Z'));
    expect(runner.run).toHaveBeenCalledTimes(1);
    const [state] = await db
      .select()
      .from(autoAbsenRetryStates)
      .where(eq(autoAbsenRetryStates.userId, userId));
    expect(state).toMatchObject({
      attemptsCompleted: 1,
      nextAttemptAt: new Date('2026-12-13T16:40:00.000Z'),
    });

    await scheduler.tick(new Date('2026-12-13T16:26:00.000Z'));
    expect(runner.run).toHaveBeenCalledTimes(1);
    await scheduler.tick(new Date('2026-12-13T16:40:00.000Z'));
    expect(runner.run).toHaveBeenCalledTimes(2);
    expect(await db.select().from(clockInLogs)).toHaveLength(1);
  });

  it.each([2, 3] as const)(
    'clears retry state after a successful attempt %i',
    async (successfulAttempt) => {
      const userId = randomUUID();
      await addUser(userId);
      const runner = createRunner();
      let attempts = 0;
      runner.run.mockImplementation(async (runUserId) => {
        attempts += 1;
        if (attempts < successfulAttempt) {
          return {
            kind: 'retry',
            reason: 'monev_unavailable',
            date: '2026-12-13',
          };
        }
        return logAutoResult(runUserId, '2026-12-13', 'succeeded', null);
      });
      const scheduler = createAutoAbsenScheduler({ db, runner });

      await scheduler.tick(new Date('2026-12-13T10:00:00.000Z'));
      if (successfulAttempt === 3) {
        await scheduler.tick(new Date('2026-12-13T10:20:00.000Z'));
      }
      await scheduler.tick(
        new Date(
          successfulAttempt === 2
            ? '2026-12-13T10:20:00.000Z'
            : '2026-12-13T10:40:00.000Z'
        )
      );

      expect(runner.run).toHaveBeenCalledTimes(successfulAttempt);
      const logs = await db
        .select()
        .from(clockInLogs)
        .where(
          and(
            eq(clockInLogs.userId, userId),
            eq(clockInLogs.date, '2026-12-13')
          )
        );
      expect(logs).toHaveLength(1);
      expect(logs[0]).toMatchObject({ mode: 'auto', outcome: 'succeeded' });
      expect(
        await db
          .select()
          .from(autoAbsenRetryStates)
          .where(eq(autoAbsenRetryStates.userId, userId))
      ).toHaveLength(0);
    }
  );

  it('resumes a persisted retry after scheduler recreation and config edits', async () => {
    const userId = randomUUID();
    await addUser(userId);
    const firstRunner = createRunner();
    const firstScheduler = createAutoAbsenScheduler({
      db,
      runner: firstRunner,
    });
    await firstScheduler.tick(new Date('2026-12-13T10:00:00.000Z'));

    await db
      .update(guardConfigs)
      .set({ clockInTime: '23:00' })
      .where(eq(guardConfigs.userId, userId));
    const resumedRunner = createRunner();
    resumedRunner.run.mockImplementation(async (runUserId) =>
      logAutoResult(runUserId, '2026-12-13', 'succeeded', null)
    );
    const resumedScheduler = createAutoAbsenScheduler({
      db,
      runner: resumedRunner,
    });

    await resumedScheduler.tick(new Date('2026-12-13T10:19:00.000Z'));
    expect(resumedRunner.run).not.toHaveBeenCalled();
    await resumedScheduler.tick(new Date('2026-12-13T10:20:00.000Z'));
    expect(resumedRunner.run).toHaveBeenCalledExactlyOnceWith(userId);
    expect(
      await db
        .select()
        .from(autoAbsenRetryStates)
        .where(eq(autoAbsenRetryStates.userId, userId))
    ).toHaveLength(0);
  });

  it.each([
    'queue_empty',
    'location_missing',
    'siapkerja_auth_failed',
  ] as const)('clears retry state on permanent failure %s', async (reason) => {
    const userId = randomUUID();
    await addUser(userId);
    await addRetryState({
      userId,
      date: '2026-12-13',
      attemptsCompleted: 1,
      scheduledAt: new Date('2026-12-13T10:00:00.000Z'),
      nextAttemptAt: new Date('2026-12-13T10:20:00.000Z'),
    });
    const runner = createRunner();
    runner.run.mockImplementation(async (runUserId) =>
      logAutoResult(runUserId, '2026-12-13', 'failed', reason)
    );
    const scheduler = createAutoAbsenScheduler({ db, runner });

    await scheduler.tick(new Date('2026-12-13T10:20:00.000Z'));

    expect(runner.run).toHaveBeenCalledExactlyOnceWith(userId);
    expect(
      await db
        .select()
        .from(autoAbsenRetryStates)
        .where(eq(autoAbsenRetryStates.userId, userId))
    ).toHaveLength(0);
    const logs = await db
      .select()
      .from(clockInLogs)
      .where(eq(clockInLogs.userId, userId));
    expect(logs).toHaveLength(1);
    expect(logs[0]).toMatchObject({ outcome: 'failed', reason });
  });

  it('does not attempt a retry twice when the runner logs after Jakarta midnight', async () => {
    const userId = randomUUID();
    await addUser(userId, '23:00');
    await addRetryState({
      userId,
      date: '2026-12-13',
      attemptsCompleted: 1,
      scheduledAt: new Date('2026-12-13T16:00:00.000Z'),
      nextAttemptAt: new Date('2026-12-13T16:40:00.000Z'),
    });
    const runner = createRunner();
    runner.run.mockImplementation(async (runUserId) =>
      logAutoResult(runUserId, '2026-12-14', 'succeeded', null)
    );
    const scheduler = createAutoAbsenScheduler({ db, runner });

    await scheduler.tick(new Date('2026-12-13T16:59:00.000Z'));

    expect(runner.run).toHaveBeenCalledExactlyOnceWith(userId);
    expect(
      await db.select().from(clockInLogs).where(eq(clockInLogs.userId, userId))
    ).toHaveLength(1);
  });

  it('prunes prior Jakarta dates without running their retries', async () => {
    const userId = randomUUID();
    await addUser(userId, '17:00', false);
    await addRetryState({
      userId,
      date: '2026-12-13',
      attemptsCompleted: 1,
      scheduledAt: new Date('2026-12-13T10:00:00.000Z'),
      nextAttemptAt: new Date('2026-12-13T10:20:00.000Z'),
    });
    const runner = createRunner();
    const scheduler = createAutoAbsenScheduler({ db, runner });

    await scheduler.tick(new Date('2026-12-13T17:00:00.000Z'));

    expect(runner.run).not.toHaveBeenCalled();
    expect(await db.select().from(autoAbsenRetryStates)).toHaveLength(0);
  });

  it('uses a Postgres advisory lock across instances and overlapping ticks', async () => {
    const userId = randomUUID();
    await addUser(userId);
    const firstRunner = createRunner();
    const secondRunner = createRunner();
    let signalStarted!: () => void;
    let releaseRunner!: () => void;
    const started = new Promise<void>((resolve) => {
      signalStarted = resolve;
    });
    const runnerGate = new Promise<void>((resolve) => {
      releaseRunner = resolve;
    });
    firstRunner.run.mockImplementation(async () => {
      signalStarted();
      await runnerGate;
      return {
        kind: 'retry',
        reason: 'monev_unavailable',
        date: '2026-12-13',
      };
    });
    const otherDb = createDbClient(process.env.DATABASE_URL);
    const firstScheduler = createAutoAbsenScheduler({
      db,
      runner: firstRunner,
    });
    const secondScheduler = createAutoAbsenScheduler({
      db: otherDb,
      runner: secondRunner,
    });
    const now = new Date('2026-12-13T10:00:00.000Z');

    try {
      const firstTick = firstScheduler.tick(now);
      await started;
      const overlappingTick = firstScheduler.tick(now);
      await secondScheduler.tick(now);
      expect(firstRunner.run).toHaveBeenCalledExactlyOnceWith(userId);
      expect(secondRunner.run).not.toHaveBeenCalled();
      releaseRunner();
      await Promise.all([firstTick, overlappingTick]);
      await secondScheduler.tick(new Date('2026-12-13T10:20:00.000Z'));
      expect(secondRunner.run).toHaveBeenCalledExactlyOnceWith(userId);
    } finally {
      releaseRunner();
      await otherDb.$client.end();
    }
  });
});
