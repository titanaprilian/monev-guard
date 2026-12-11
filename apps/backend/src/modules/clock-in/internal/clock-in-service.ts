import { randomUUID } from 'node:crypto';
import { and, asc, desc, eq, sql } from 'drizzle-orm';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import {
  ClockInInvalidInputError,
  ClockInQueueEntryNotFoundError,
  ClockInUpstreamError,
  SiapkerjaNotConnectedError,
  MagangHubApiError,
  type ClockInDryRunResult,
  type ClockInExecutionInput,
  type ClockInExecutionResult,
  type ClockInGuardEvaluation,
  type ClockInLogEntry,
  type ClockInMode,
  type ClockInOutcome,
  type ClockInService,
  type GuardConfig,
  type LogRotationEntry,
} from '@repo/contracts';
import { clockInLogs, logRotationEntries, type ClockInLogRow } from '@repo/db';
import type { MagangHubBaseClient } from '../../maganghub';
import type { SiapkerjaMonevAccessProvider } from '../../siapkerja';
import type { GuardService } from '@repo/contracts';

const JAKARTA_TIME_ZONE = 'Asia/Jakarta';
const ATTENDANCE_PAGE_SIZE = 100;
const HOLIDAY_WARNING =
  'Could not check national holidays; proceeding without that check.';
const WEEKDAY_BY_NAME = {
  Monday: 'monday',
  Tuesday: 'tuesday',
  Wednesday: 'wednesday',
  Thursday: 'thursday',
  Friday: 'friday',
  Saturday: 'saturday',
  Sunday: 'sunday',
} as const;

export type MagangHubClockInClient = Pick<
  MagangHubBaseClient,
  | 'getSystemTime'
  | 'getAttendances'
  | 'listAllHolidays'
  | 'submitAttendanceWithDailyLog'
>;

export type ClockInServiceDeps = {
  guard: Pick<GuardService, 'getConfig'>;
  magangHub: MagangHubClockInClient;
  siapkerja: SiapkerjaMonevAccessProvider;
};

type RemoteEvaluation =
  | {
      date: string;
      status: 'ready';
      accessToken: string;
      guard: ClockInGuardEvaluation;
      attendanceId: string | null;
      holidayWarning: string | null;
    }
  | {
      date: string;
      status: 'unconfigured';
      guard: ClockInGuardEvaluation;
      attendanceId: null;
      holidayWarning: null;
    };

type ReadyEvaluation = Extract<RemoteEvaluation, { status: 'ready' }>;

type ClockInExecutionPlan =
  | {
      status: 'skip';
      date: string;
      reason: string;
      monevAttendanceId: string | null;
    }
  | {
      status: 'submit';
      remote: ReadyEvaluation;
      location: string;
      latitude: number;
      longitude: number;
    };

type AuditInput = {
  userId: string;
  date: string;
  mode: ClockInMode;
  outcome: ClockInOutcome;
  reason: string | null;
  logRotationEntryId: string | null;
  monevAttendanceId: string | null;
};

function jakartaDateNow(): string {
  const values = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: JAKARTA_TIME_ZONE,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    })
      .formatToParts(new Date())
      .map(({ type, value }) => [type, value])
  );
  return `${values.year}-${values.month}-${values.day}`;
}

function isDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return (
    Number.isFinite(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === value
  );
}

type Weekday = (typeof WEEKDAY_BY_NAME)[keyof typeof WEEKDAY_BY_NAME];

function weekdayForDate(date: string): Weekday {
  const weekday = new Intl.DateTimeFormat('en-US', {
    timeZone: JAKARTA_TIME_ZONE,
    weekday: 'long',
  }).format(new Date(`${date}T12:00:00+07:00`));
  const mapped = Object.entries(WEEKDAY_BY_NAME).find(
    ([name]) => name === weekday
  )?.[1];
  if (!mapped) {
    throw new ClockInInvalidInputError('Monev returned an invalid date');
  }
  return mapped;
}

function evaluateGuard(input: {
  date: string;
  config: GuardConfig;
  holidays: Awaited<ReturnType<MagangHubClockInClient['listAllHolidays']>>;
}): ClockInGuardEvaluation {
  const weekday = weekdayForDate(input.date);
  if (input.config.offDays.includes(weekday)) {
    return { status: 'blocked', reason: 'off_day', holiday: null };
  }

  const holiday = input.holidays.find(
    (item) => item.isNational && item.date === input.date
  );
  if (holiday) {
    return { status: 'blocked', reason: 'national_holiday', holiday };
  }
  return { status: 'allowed' };
}

function parseMode(value: string): ClockInMode {
  if (value === 'manual' || value === 'override') return value;
  throw new Error(`Unexpected clock-in mode in database: ${value}`);
}

function parseOutcome(value: string): ClockInOutcome {
  if (value === 'succeeded' || value === 'skipped' || value === 'failed') {
    return value;
  }
  throw new Error(`Unexpected clock-in outcome in database: ${value}`);
}

function toClockInLog(row: ClockInLogRow): ClockInLogEntry {
  return {
    id: row.id,
    userId: row.userId,
    date: row.date,
    mode: parseMode(row.mode),
    outcome: parseOutcome(row.outcome),
    reason: row.reason,
    logRotationEntryId: row.logRotationEntryId,
    monevAttendanceId: row.monevAttendanceId,
    createdAt: row.createdAt,
  };
}

function resolveDryRunState(input: {
  remote: RemoteEvaluation;
  config: GuardConfig;
  queuedEntries: LogRotationEntry[];
}): ClockInDryRunResult['state'] {
  if (input.remote.status === 'unconfigured') return 'unconfigured';
  if (input.remote.attendanceId) return 'already_clocked_in';
  if (input.remote.guard.status === 'blocked') return 'guarded';
  if (
    !input.config.location ||
    input.config.latitude === null ||
    input.config.longitude === null
  ) {
    return 'location_missing';
  }
  if (input.queuedEntries.length === 0) return 'queue_empty';
  return 'ready';
}

export function createClockInServiceInternal<
  THKT extends PgQueryResultHKT,
  TSchema extends Record<string, unknown> = Record<string, unknown>,
>(db: PgDatabase<THKT, TSchema>, deps: ClockInServiceDeps): ClockInService {
  async function evaluateToday(
    userId: string,
    config: GuardConfig
  ): Promise<RemoteEvaluation> {
    try {
      return await deps.siapkerja.withMonevAccess(userId, async (access) => {
        if (access.kind === 'unconfigured') {
          return {
            date: jakartaDateNow(),
            status: 'unconfigured',
            guard: { status: 'allowed' },
            attendanceId: null,
            holidayWarning: null,
          };
        }

        try {
          const systemTime = await deps.magangHub.getSystemTime(
            access.accessToken
          );
          if (!isDate(systemTime.date)) {
            throw new ClockInUpstreamError(
              'Monev returned an invalid current date'
            );
          }

          const [attendanceResult, holidayResult] = await Promise.all([
            deps.magangHub.getAttendances(access.accessToken, {
              participantId: access.participantId,
              startDate: systemTime.date,
              endDate: systemTime.date,
              limit: ATTENDANCE_PAGE_SIZE,
            }),
            config.skipNationalHolidays
              ? deps.magangHub
                  .listAllHolidays(access.accessToken)
                  .then((holidays) => ({ holidays, warning: null }))
                  .catch(() => ({ holidays: [], warning: HOLIDAY_WARNING }))
              : Promise.resolve({ holidays: [], warning: null }),
          ]);
          const attendance = attendanceResult.items.find(
            (item) => item.date === systemTime.date
          );
          return {
            date: systemTime.date,
            status: 'ready',
            accessToken: access.accessToken,
            guard: evaluateGuard({
              date: systemTime.date,
              config,
              holidays: holidayResult.holidays,
            }),
            attendanceId: attendance?.id ?? null,
            holidayWarning: holidayResult.warning,
          };
        } catch (error) {
          if (error instanceof ClockInUpstreamError) throw error;
          throw new ClockInUpstreamError(undefined, { cause: error });
        }
      });
    } catch (error) {
      if (error instanceof SiapkerjaNotConnectedError) {
        return {
          date: jakartaDateNow(),
          status: 'unconfigured',
          guard: { status: 'allowed' },
          attendanceId: null,
          holidayWarning: null,
        };
      }
      if (error instanceof ClockInUpstreamError) throw error;
      throw new ClockInUpstreamError(undefined, { cause: error });
    }
  }

  async function queuedEntries(userId: string): Promise<LogRotationEntry[]> {
    const rows = await db
      .select({
        id: logRotationEntries.id,
        activityLog: logRotationEntries.activityLog,
        lessonLearned: logRotationEntries.lessonLearned,
        obstacles: logRotationEntries.obstacles,
        position: logRotationEntries.position,
        used: logRotationEntries.used,
        usedAt: logRotationEntries.usedAt,
        createdAt: logRotationEntries.createdAt,
        updatedAt: logRotationEntries.updatedAt,
      })
      .from(logRotationEntries)
      .where(
        and(
          eq(logRotationEntries.userId, userId),
          eq(logRotationEntries.used, false)
        )
      )
      .orderBy(asc(logRotationEntries.position));
    return rows;
  }

  function selectQueueEntry(
    entries: LogRotationEntry[],
    selectedEntryId?: string
  ): LogRotationEntry | null {
    if (selectedEntryId === undefined) return entries[0] ?? null;
    const selected = entries.find((entry) => entry.id === selectedEntryId);
    if (!selected) throw new ClockInQueueEntryNotFoundError();
    return selected;
  }

  function makeDryRun(input: {
    remote: RemoteEvaluation;
    config: GuardConfig;
    entries: LogRotationEntry[];
    selectedEntryId?: string;
  }): ClockInDryRunResult {
    const selected = selectQueueEntry(input.entries, input.selectedEntryId);
    return {
      date: input.remote.date,
      state: resolveDryRunState({
        remote: input.remote,
        config: input.config,
        queuedEntries: input.entries,
      }),
      guard: input.remote.guard,
      location: {
        name: input.config.location,
        latitude: input.config.latitude,
        longitude: input.config.longitude,
        fromProfile: input.config.locationFromProfile,
      },
      attendanceId: input.remote.attendanceId,
      queuedEntries: input.entries,
      selectedEntryId: selected?.id ?? null,
      holidayWarning: input.remote.holidayWarning,
    };
  }

  async function writeAudit(
    tx: typeof db,
    input: AuditInput
  ): Promise<ClockInExecutionResult> {
    const [row] = await tx
      .insert(clockInLogs)
      .values({ id: randomUUID(), ...input, createdAt: new Date() })
      .returning();
    if (!row) throw new Error('failed to persist clock-in audit log');
    const log = toClockInLog(row);
    return { outcome: log.outcome, log };
  }

  async function recordSkipped(
    tx: typeof db,
    input: Omit<AuditInput, 'outcome'>
  ): Promise<ClockInExecutionResult> {
    return writeAudit(tx, { ...input, outcome: 'skipped' });
  }

  function executionPlan(input: {
    remote: RemoteEvaluation;
    config: GuardConfig;
    force: boolean;
  }): ClockInExecutionPlan {
    if (input.remote.status === 'unconfigured') {
      return {
        status: 'skip',
        date: input.remote.date,
        reason: 'monev_not_configured',
        monevAttendanceId: null,
      };
    }
    if (input.remote.attendanceId) {
      return {
        status: 'skip',
        date: input.remote.date,
        reason: 'already_clocked_in',
        monevAttendanceId: input.remote.attendanceId,
      };
    }
    if (input.remote.guard.status === 'blocked' && !input.force) {
      return {
        status: 'skip',
        date: input.remote.date,
        reason: input.remote.guard.reason,
        monevAttendanceId: null,
      };
    }
    const { location, latitude, longitude } = input.config;
    if (!location || latitude === null || longitude === null) {
      return {
        status: 'skip',
        date: input.remote.date,
        reason: 'location_not_configured',
        monevAttendanceId: null,
      };
    }
    return {
      status: 'submit',
      remote: input.remote,
      location,
      latitude,
      longitude,
    };
  }

  async function executeLocked(
    tx: typeof db,
    userId: string,
    input: ClockInExecutionInput
  ): Promise<ClockInExecutionResult> {
    const mode: ClockInMode = input.force ? 'override' : 'manual';
    const config = await deps.guard.getConfig(userId);
    let remote: RemoteEvaluation;
    try {
      remote = await evaluateToday(userId, config);
    } catch {
      return writeAudit(tx, {
        userId,
        date: jakartaDateNow(),
        mode,
        outcome: 'failed',
        reason: 'monev_unavailable',
        logRotationEntryId: null,
        monevAttendanceId: null,
      });
    }

    const plan = executionPlan({
      remote,
      config,
      force: input.force ?? false,
    });
    if (plan.status === 'skip') {
      return recordSkipped(tx, {
        userId,
        date: plan.date,
        mode,
        reason: plan.reason,
        logRotationEntryId: null,
        monevAttendanceId: plan.monevAttendanceId,
      });
    }

    const entries = await queuedEntries(userId);
    const selected = selectQueueEntry(entries, input.logRotationEntryId);
    if (!selected) {
      return recordSkipped(tx, {
        userId,
        date: plan.remote.date,
        mode,
        reason: 'log_rotation_queue_empty',
        logRotationEntryId: null,
        monevAttendanceId: null,
      });
    }

    let attendance;
    try {
      attendance = await deps.magangHub.submitAttendanceWithDailyLog(
        plan.remote.accessToken,
        {
          date: plan.remote.date,
          latitude: plan.latitude,
          longitude: plan.longitude,
          location: plan.location,
          activityLog: selected.activityLog,
          lessonLearned: selected.lessonLearned,
          obstacles: selected.obstacles,
        }
      );
    } catch (error) {
      const conflict =
        error instanceof MagangHubApiError && error.statusCode === 409;
      return writeAudit(tx, {
        userId,
        date: plan.remote.date,
        mode,
        outcome: conflict ? 'skipped' : 'failed',
        reason: conflict ? 'already_clocked_in' : 'submission_failed',
        logRotationEntryId: selected.id,
        monevAttendanceId: null,
      });
    }

    const now = new Date();
    const [usedEntry] = await tx
      .update(logRotationEntries)
      .set({ used: true, usedAt: now, updatedAt: now })
      .where(
        and(
          eq(logRotationEntries.id, selected.id),
          eq(logRotationEntries.userId, userId),
          eq(logRotationEntries.used, false)
        )
      )
      .returning({ id: logRotationEntries.id });
    if (!usedEntry) throw new ClockInQueueEntryNotFoundError();

    return writeAudit(tx, {
      userId,
      date: plan.remote.date,
      mode,
      outcome: 'succeeded',
      reason: null,
      logRotationEntryId: selected.id,
      monevAttendanceId: attendance.id,
    });
  }

  return {
    async dryRun(userId, logRotationEntryId) {
      const config = await deps.guard.getConfig(userId);
      const remote = await evaluateToday(userId, config);
      return makeDryRun({
        remote,
        config,
        entries: await queuedEntries(userId),
        selectedEntryId: logRotationEntryId,
      });
    },

    async execute(userId, input = {}) {
      if (
        input.logRotationEntryId !== undefined &&
        !input.logRotationEntryId.trim()
      ) {
        throw new ClockInInvalidInputError(
          'logRotationEntryId must not be empty'
        );
      }
      return db.transaction(async (tx) => {
        await tx.execute(
          sql`SELECT pg_advisory_xact_lock(hashtext(${userId}))`
        );
        return executeLocked(tx, userId, input);
      });
    },

    async listLogs(userId) {
      const rows = await db
        .select()
        .from(clockInLogs)
        .where(eq(clockInLogs.userId, userId))
        .orderBy(desc(clockInLogs.createdAt))
        .limit(20);
      return rows.map(toClockInLog);
    },
  };
}
