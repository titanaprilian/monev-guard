import { randomUUID } from 'node:crypto';
import { and, asc, eq, exists, lt, lte, notExists } from 'drizzle-orm';
import type {
  AutoAbsenOutcomeEvent,
  AutoClockInResult,
  AutoClockInRunner,
} from '@repo/contracts';
import {
  autoAbsenRetryStates,
  clockInLogs,
  guardConfigs,
  type DbClient,
} from '@repo/db';
import { withAdvisoryLock } from '../../../lib/advisory-lock';

const JAKARTA_TIME_ZONE = 'Asia/Jakarta';
const JAKARTA_OFFSET_HOURS = 7;
const TICK_INTERVAL_MS = 60_000;
const RETRY_WINDOW_MS = 60 * 60_000;
const MAX_ATTEMPTS = 3;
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

function jakartaDateTimeToInstant(date: string, time: string): Date {
  const [year, month, day] = date.split('-').map(Number);
  const [hour, minute] = time.split(':').map(Number);
  return new Date(
    Date.UTC(year!, month! - 1, day!, hour! - JAKARTA_OFFSET_HOURS, minute!)
  );
}

function nextJakartaDate(date: string): string {
  const [year, month, day] = date.split('-').map(Number);
  return new Date(Date.UTC(year!, month! - 1, day! + 1))
    .toISOString()
    .slice(0, 10);
}

function retrySlots(scheduledAt: Date, date: string): Date[] {
  const midnight = jakartaDateTimeToInstant(nextJakartaDate(date), '00:00');
  const windowEnd = new Date(
    Math.min(scheduledAt.getTime() + RETRY_WINDOW_MS, midnight.getTime())
  );
  const windowLength = windowEnd.getTime() - scheduledAt.getTime();

  return [0, 1, 2].map(
    (slot) => new Date(scheduledAt.getTime() + (windowLength * slot) / 3)
  );
}

function nextRetryAt(
  scheduledAt: Date,
  date: string,
  attemptsCompleted: number,
  now: Date
): Date | null {
  return (
    retrySlots(scheduledAt, date)
      .slice(attemptsCompleted)
      .find((slot) => slot.getTime() > now.getTime()) ?? null
  );
}

export function createAutoAbsenScheduler(input: {
  db: DbClient;
  runner: Pick<AutoClockInRunner, 'run'>;
  onOutcome?: (event: AutoAbsenOutcomeEvent) => Promise<void>;
}): AutoAbsenScheduler {
  let interval: ReturnType<typeof setInterval> | undefined;
  let activeTick: Promise<void> | undefined;
  const pendingOutcomes = new Set<Promise<void>>();

  function emitOutcome(event: AutoAbsenOutcomeEvent): void {
    if (!input.onOutcome) return;

    let delivery: Promise<void>;
    try {
      delivery = Promise.resolve(input.onOutcome(event));
    } catch (error) {
      console.error('Auto-absen outcome notification failed', {
        userId: event.userId,
        error,
      });
      return;
    }

    const tracked = delivery
      .catch((error: unknown) => {
        console.error('Auto-absen outcome notification failed', {
          userId: event.userId,
          error,
        });
      })
      .finally(() => {
        pendingOutcomes.delete(tracked);
      });

    pendingOutcomes.add(tracked);
  }

  async function finishWithFailure(
    userId: string,
    date: string,
    reason: string,
    now: Date
  ): Promise<void> {
    await input.db.transaction(async (tx) => {
      await tx.insert(clockInLogs).values({
        id: randomUUID(),
        userId,
        date,
        mode: 'auto',
        outcome: 'failed',
        reason,
        logRotationEntryId: null,
        monevAttendanceId: null,
        createdAt: now,
      });
      await tx
        .delete(autoAbsenRetryStates)
        .where(
          and(
            eq(autoAbsenRetryStates.userId, userId),
            eq(autoAbsenRetryStates.date, date)
          )
        );
    });
  }

  async function attemptUser(
    userId: string,
    date: string,
    scheduledAt: Date,
    attemptsCompleted: number,
    now: Date
  ): Promise<void> {
    let result: AutoClockInResult;
    try {
      result = await input.runner.run(userId);
    } catch (error) {
      console.error('Auto-absen run failed for user', { userId, error });
      result = { kind: 'retry', reason: 'submission_failed', date };
    }

    if (result.kind === 'logged') {
      await input.db
        .delete(autoAbsenRetryStates)
        .where(
          and(
            eq(autoAbsenRetryStates.userId, userId),
            eq(autoAbsenRetryStates.date, date)
          )
        );
      emitOutcome({
        userId,
        date: result.log.date,
        outcome: result.outcome,
        reason: result.log.reason,
        monevAttendanceId: result.log.monevAttendanceId,
      });
      return;
    }

    const completed = attemptsCompleted + 1;
    const nextAttemptAt = nextRetryAt(scheduledAt, date, completed, now);
    if (completed >= MAX_ATTEMPTS || nextAttemptAt === null) {
      await finishWithFailure(userId, date, result.reason, now);
      emitOutcome({
        userId,
        date,
        outcome: 'failed',
        reason: result.reason,
        monevAttendanceId: null,
      });
      return;
    }

    await input.db
      .insert(autoAbsenRetryStates)
      .values({
        userId,
        date,
        attemptsCompleted: completed,
        scheduledAt,
        nextAttemptAt,
      })
      .onConflictDoUpdate({
        target: [autoAbsenRetryStates.userId, autoAbsenRetryStates.date],
        set: {
          attemptsCompleted: completed,
          scheduledAt,
          nextAttemptAt,
        },
      });
  }

  async function runLockedTick(now: Date): Promise<void> {
    const localTime = getJakartaLocalDateTime(now);
    const autoLogQuery = (
      userId: typeof guardConfigs.userId | typeof autoAbsenRetryStates.userId
    ) =>
      input.db
        .select({ userId: clockInLogs.userId })
        .from(clockInLogs)
        .where(
          and(
            eq(clockInLogs.userId, userId),
            eq(clockInLogs.date, localTime.date),
            eq(clockInLogs.mode, 'auto')
          )
        );
    await withAdvisoryLock(
      input.db,
      ADVISORY_LOCK_NAMESPACE,
      ADVISORY_LOCK_ID,
      async () => {
        await input.db
          .delete(autoAbsenRetryStates)
          .where(lt(autoAbsenRetryStates.date, localTime.date));

        await input.db
          .delete(autoAbsenRetryStates)
          .where(
            and(
              eq(autoAbsenRetryStates.date, localTime.date),
              exists(autoLogQuery(autoAbsenRetryStates.userId))
            )
          );

        const retryCandidates = await input.db
          .select({
            userId: autoAbsenRetryStates.userId,
            date: autoAbsenRetryStates.date,
            attemptsCompleted: autoAbsenRetryStates.attemptsCompleted,
            scheduledAt: autoAbsenRetryStates.scheduledAt,
          })
          .from(autoAbsenRetryStates)
          .innerJoin(
            guardConfigs,
            eq(guardConfigs.userId, autoAbsenRetryStates.userId)
          )
          .where(
            and(
              eq(autoAbsenRetryStates.date, localTime.date),
              lte(autoAbsenRetryStates.nextAttemptAt, now),
              eq(guardConfigs.autoAbsen, true),
              notExists(autoLogQuery(autoAbsenRetryStates.userId))
            )
          )
          .orderBy(asc(autoAbsenRetryStates.userId));

        const retryUserIds = new Set(
          retryCandidates.map(({ userId }) => userId)
        );
        for (const retry of retryCandidates) {
          try {
            await attemptUser(
              retry.userId,
              retry.date,
              retry.scheduledAt,
              retry.attemptsCompleted,
              now
            );
          } catch (error) {
            console.error('Auto-absen run failed for user', {
              userId: retry.userId,
              error,
            });
          }
        }

        const candidates = await input.db
          .select({
            userId: guardConfigs.userId,
            clockInTime: guardConfigs.clockInTime,
          })
          .from(guardConfigs)
          .where(
            and(
              eq(guardConfigs.autoAbsen, true),
              lte(guardConfigs.clockInTime, localTime.time),
              notExists(autoLogQuery(guardConfigs.userId)),
              notExists(
                input.db
                  .select({ userId: autoAbsenRetryStates.userId })
                  .from(autoAbsenRetryStates)
                  .where(
                    and(
                      eq(autoAbsenRetryStates.userId, guardConfigs.userId),
                      eq(autoAbsenRetryStates.date, localTime.date)
                    )
                  )
              )
            )
          )
          .orderBy(asc(guardConfigs.userId));

        for (const { userId, clockInTime } of candidates) {
          if (retryUserIds.has(userId)) continue;
          try {
            await attemptUser(
              userId,
              localTime.date,
              jakartaDateTimeToInstant(localTime.date, clockInTime),
              0,
              now
            );
          } catch (error) {
            console.error('Auto-absen run failed for user', { userId, error });
          }
        }
      }
    );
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
    if (pendingOutcomes.size > 0) {
      await Promise.allSettled([...pendingOutcomes]);
    }
  }

  return { start, stop, tick };
}
