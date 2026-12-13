import { and, asc, eq, lte, notExists } from 'drizzle-orm';
import type { AutoClockInRunner } from '@repo/contracts';
import { clockInLogs, guardConfigs, type DbClient } from '@repo/db';

const JAKARTA_TIME_ZONE = 'Asia/Jakarta';
const TICK_INTERVAL_MS = 60_000;
const ADVISORY_LOCK_NAMESPACE = 73_001_060;
const ADVISORY_LOCK_ID = 1;

type AutoAbsenScheduler = {
  start(): void;
  stop(): Promise<void>;
  tick(now?: Date): Promise<void>;
};

export type JakartaLocalDateTime = {
  date: string;
  time: string;
};

export function getJakartaLocalDateTime(now: Date): JakartaLocalDateTime {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: JAKARTA_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(now);
  const part = (type: Intl.DateTimeFormatPartTypes): string => {
    const value = parts.find((item) => item.type === type)?.value;
    if (value === undefined) {
      throw new Error(`Missing ${type} while formatting Jakarta time`);
    }
    return value;
  };

  return {
    date: `${part('year')}-${part('month')}-${part('day')}`,
    time: `${part('hour')}:${part('minute')}`,
  };
}

export function createAutoAbsenScheduler(input: {
  db: DbClient;
  runner: Pick<AutoClockInRunner, 'run'>;
}): AutoAbsenScheduler {
  let interval: ReturnType<typeof setInterval> | undefined;
  let activeTick: Promise<void> | undefined;

  async function runLockedTick(now: Date): Promise<void> {
    const localTime = getJakartaLocalDateTime(now);
    const session = await input.db.$client.reserve();
    let lockAcquired = false;

    try {
      const lockRows = await session`
        SELECT pg_try_advisory_lock(${ADVISORY_LOCK_NAMESPACE}, ${ADVISORY_LOCK_ID}) AS acquired
      `;
      lockAcquired = lockRows[0]?.acquired === true;
      if (!lockAcquired) return;

      const candidates = await input.db
        .select({ userId: guardConfigs.userId })
        .from(guardConfigs)
        .where(
          and(
            eq(guardConfigs.autoAbsen, true),
            lte(guardConfigs.clockInTime, localTime.time),
            notExists(
              input.db
                .select({ userId: clockInLogs.userId })
                .from(clockInLogs)
                .where(
                  and(
                    eq(clockInLogs.userId, guardConfigs.userId),
                    eq(clockInLogs.date, localTime.date),
                    eq(clockInLogs.mode, 'auto')
                  )
                )
            )
          )
        )
        .orderBy(asc(guardConfigs.userId));

      for (const { userId } of candidates) {
        try {
          await input.runner.run(userId);
        } catch (error) {
          console.error('Auto-absen run failed for user', { userId, error });
        }
      }
    } finally {
      try {
        if (lockAcquired) {
          await session`
            SELECT pg_advisory_unlock(${ADVISORY_LOCK_NAMESPACE}, ${ADVISORY_LOCK_ID})
          `;
        }
      } finally {
        await session.release();
      }
    }
  }

  async function tick(now = new Date()): Promise<void> {
    if (activeTick) return activeTick;

    const runningTick = runLockedTick(now);
    activeTick = runningTick;
    try {
      await runningTick;
    } finally {
      activeTick = undefined;
    }
  }

  function start(): void {
    if (interval !== undefined) return;

    void tick().catch((error: unknown) => {
      console.error('Auto-absen scheduler tick failed', error);
    });
    interval = setInterval(() => {
      void tick().catch((error: unknown) => {
        console.error('Auto-absen scheduler tick failed', error);
      });
    }, TICK_INTERVAL_MS);
  }

  async function stop(): Promise<void> {
    if (interval !== undefined) {
      clearInterval(interval);
      interval = undefined;
    }
    await activeTick;
  }

  return { start, stop, tick };
}
