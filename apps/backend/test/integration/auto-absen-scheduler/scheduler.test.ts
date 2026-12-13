import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { describe, expect, it, vi } from 'vitest';
import { clockInLogs, createDbClient, guardConfigs, users } from '@repo/db';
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

function createRunner() {
  return {
    run: vi.fn().mockResolvedValue({
      kind: 'retry' as const,
      reason: 'monev_unavailable' as const,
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
    const now = new Date('2026-12-13T10:00:00.000Z');
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
    vi.setSystemTime(now);
    const scheduler = createAutoAbsenScheduler({ db, runner });

    try {
      scheduler.start();
      await scheduler.tick(now);
      expect(runner.run).toHaveBeenCalledTimes(1);

      await vi.advanceTimersByTimeAsync(59_999);
      expect(runner.run).toHaveBeenCalledTimes(1);
      await vi.advanceTimersByTimeAsync(1);
      await scheduler.tick(now);
      expect(runner.run).toHaveBeenCalledTimes(2);

      await scheduler.stop();
      await vi.advanceTimersByTimeAsync(60_000);
      expect(runner.run).toHaveBeenCalledTimes(2);
    } finally {
      await scheduler.stop();
      vi.useRealTimers();
    }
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
      await secondScheduler.tick(now);
      expect(secondRunner.run).toHaveBeenCalledExactlyOnceWith(userId);
    } finally {
      releaseRunner();
      await otherDb.$client.end();
    }
  });
});
