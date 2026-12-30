import { and, asc, eq, isNotNull, isNull } from 'drizzle-orm';
import {
  DEFAULT_MONEV_WEB_URL,
  type TodayAttendanceStatus,
  type Weekday,
} from '@repo/contracts';
import {
  clockInReminderStates,
  guardConfigs,
  notificationConfigs,
  siapkerjaAccounts,
  type DbClient,
} from '@repo/db';
import { withAdvisoryLock } from '../../../lib/advisory-lock';
import { getJakartaLocalDateTime } from '../../auto-absen-scheduler';
import type { TelegramChannel } from './telegram-channel';

const DEFAULT_TICK_INTERVAL_MS = 60_000;
const ADVISORY_LOCK_NAMESPACE = 73_001_061;
const ADVISORY_LOCK_ID = 1;
const JAKARTA_TIME_ZONE = 'Asia/Jakarta';

const WEEKDAYS = [
  'sunday',
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
] as const satisfies readonly Weekday[];

export interface ReminderScheduler {
  start(): void;
  stop(): Promise<void>;
  tick(now?: Date): Promise<void>;
}

export interface CreateReminderSchedulerDeps {
  db: DbClient;
  channel: TelegramChannel;
  attendance: {
    getTodayStatus(userId: string): Promise<TodayAttendanceStatus>;
  };
  monevWebUrl?: string;
  tickIntervalMs?: number;
}

type ReminderCandidate = {
  userId: string;
  telegramChatId: string;
  leadMinutes: number;
  intervalMinutes: number;
  autoAbsen: boolean;
  clockInTime: string;
  offDays: string[];
  lastNotifiedAt: Date | null;
  sentCount: number;
};

function parseMinutesOfDay(time: string): number {
  const [hour = 0, minute = 0] = time.split(':').map(Number);
  return hour * 60 + minute;
}

function getJakartaWeekday(localDate: string): Weekday {
  const utcDay = new Date(`${localDate}T12:00:00+07:00`).getUTCDay();
  const formatted = new Intl.DateTimeFormat('en-US', {
    timeZone: JAKARTA_TIME_ZONE,
    weekday: 'long',
  }).format(new Date(`${localDate}T12:00:00+07:00`));
  const lower = formatted.toLowerCase();
  return WEEKDAYS.find((day) => day === lower) ?? WEEKDAYS[utcDay] ?? 'monday';
}

function resolveMonevWebUrl(value: string | undefined): string {
  const trimmed = value?.trim();
  return trimmed && trimmed.length > 0 ? trimmed : DEFAULT_MONEV_WEB_URL;
}

export function formatRemainingTime(minutesRemaining: number): string {
  const clamped = Math.max(0, Math.round(minutesRemaining));
  const hours = Math.floor(clamped / 60);
  const minutes = clamped % 60;
  if (hours > 0 && minutes > 0) {
    return `${hours}h ${minutes}m`;
  }
  if (hours > 0) {
    return `${hours}h`;
  }
  return `${minutes}m`;
}

export function formatReminderMessage(input: {
  reminderNumber: number;
  clockInTime: string;
  minutesRemaining: number;
  autoAbsen: boolean;
}): string {
  const autoAbsenLabel = input.autoAbsen ? 'ON' : 'OFF';
  const remaining = formatRemainingTime(input.minutesRemaining);
  return [
    `Clock-in reminder #${input.reminderNumber}`,
    '',
    `Time remaining until ${input.clockInTime} WIB: ${remaining}`,
    `Auto-Absen: ${autoAbsenLabel}`,
    'Clock in on Monev Official before your guard time.',
  ].join('\n');
}

function isWithinReminderWindow(
  nowMinutes: number,
  clockInMinutes: number,
  leadMinutes: number
): boolean {
  return (
    nowMinutes >= clockInMinutes - leadMinutes && nowMinutes < clockInMinutes
  );
}

function isReminderDue(
  lastNotifiedAt: Date | null,
  intervalMinutes: number,
  now: Date
): boolean {
  if (!lastNotifiedAt) {
    return true;
  }
  return now.getTime() - lastNotifiedAt.getTime() >= intervalMinutes * 60_000;
}

function shouldSkipCandidate(
  candidate: ReminderCandidate,
  localTime: { date: string; time: string },
  now: Date
): { skip: true } | { skip: false; minutesRemaining: number } {
  const weekday = getJakartaWeekday(localTime.date);
  if (candidate.offDays.includes(weekday)) {
    return { skip: true };
  }

  const nowMinutes = parseMinutesOfDay(localTime.time);
  const clockInMinutes = parseMinutesOfDay(candidate.clockInTime);
  if (
    !isWithinReminderWindow(nowMinutes, clockInMinutes, candidate.leadMinutes)
  ) {
    return { skip: true };
  }

  if (
    !isReminderDue(candidate.lastNotifiedAt, candidate.intervalMinutes, now)
  ) {
    return { skip: true };
  }

  return { skip: false, minutesRemaining: clockInMinutes - nowMinutes };
}

export function createReminderSchedulerInternal(
  deps: CreateReminderSchedulerDeps
): ReminderScheduler {
  const { db, channel, attendance } = deps;
  const monevWebUrl = resolveMonevWebUrl(deps.monevWebUrl);
  const tickIntervalMs = deps.tickIntervalMs ?? DEFAULT_TICK_INTERVAL_MS;

  let interval: ReturnType<typeof setInterval> | undefined;
  let activeTick: Promise<void> | undefined;

  async function recordClockedInDetected(
    userId: string,
    localDate: string,
    now: Date
  ): Promise<void> {
    await db
      .insert(clockInReminderStates)
      .values({
        userId,
        localDate,
        sentCount: 0,
        lastNotifiedAt: null,
        clockedInDetectedAt: now,
      })
      .onConflictDoUpdate({
        target: [clockInReminderStates.userId, clockInReminderStates.localDate],
        set: {
          clockedInDetectedAt: now,
        },
      });
  }

  async function recordReminderSent(
    userId: string,
    localDate: string,
    nextSentCount: number,
    now: Date
  ): Promise<void> {
    await db
      .insert(clockInReminderStates)
      .values({
        userId,
        localDate,
        sentCount: nextSentCount,
        lastNotifiedAt: now,
        clockedInDetectedAt: null,
      })
      .onConflictDoUpdate({
        target: [clockInReminderStates.userId, clockInReminderStates.localDate],
        set: {
          sentCount: nextSentCount,
          lastNotifiedAt: now,
        },
      });
  }

  async function unlinkTelegramChat(userId: string, now: Date): Promise<void> {
    await db
      .update(notificationConfigs)
      .set({
        telegramChatId: null,
        updatedAt: now,
      })
      .where(eq(notificationConfigs.userId, userId));
  }

  async function processCandidate(
    candidate: ReminderCandidate,
    localTime: { date: string; time: string },
    now: Date
  ): Promise<void> {
    const eligibility = shouldSkipCandidate(candidate, localTime, now);
    if (eligibility.skip) {
      return;
    }

    let status: TodayAttendanceStatus;
    try {
      status = await attendance.getTodayStatus(candidate.userId);
    } catch (error) {
      console.error(
        `[notifications] failed to check attendance for user ${candidate.userId}:`,
        error
      );
      return;
    }

    if (status.status === 'already_absent') {
      await recordClockedInDetected(candidate.userId, localTime.date, now);
      return;
    }

    if (status.status === 'error') {
      console.warn(
        `[notifications] transient attendance error for user ${candidate.userId}: ${status.message}`
      );
      return;
    }

    if (status.status !== 'not_yet_absent') {
      return;
    }

    const nextSentCount = candidate.sentCount + 1;
    const message = formatReminderMessage({
      reminderNumber: nextSentCount,
      clockInTime: candidate.clockInTime,
      minutesRemaining: eligibility.minutesRemaining,
      autoAbsen: candidate.autoAbsen,
    });

    const delivery = await channel.sendMessage(
      candidate.telegramChatId,
      message,
      {
        buttons: [{ text: 'Open Monev Official', url: monevWebUrl }],
      }
    );

    if (delivery.status === 'sent') {
      await recordReminderSent(
        candidate.userId,
        localTime.date,
        nextSentCount,
        now
      );
      return;
    }

    if (delivery.status === 'blocked') {
      console.warn(
        `[notifications] Telegram returned 403 for user ${candidate.userId}; unlinking chat`
      );
      await unlinkTelegramChat(candidate.userId, now);
      return;
    }

    console.error(
      `[notifications] Telegram reminder delivery failed for user ${candidate.userId}:`,
      delivery.description
    );
  }

  async function loadCandidates(
    localDate: string
  ): Promise<ReminderCandidate[]> {
    const rows = await db
      .select({
        userId: notificationConfigs.userId,
        telegramChatId: notificationConfigs.telegramChatId,
        leadMinutes: notificationConfigs.leadMinutes,
        intervalMinutes: notificationConfigs.intervalMinutes,
        autoAbsen: guardConfigs.autoAbsen,
        clockInTime: guardConfigs.clockInTime,
        offDays: guardConfigs.offDays,
        lastNotifiedAt: clockInReminderStates.lastNotifiedAt,
        sentCount: clockInReminderStates.sentCount,
      })
      .from(notificationConfigs)
      .innerJoin(
        guardConfigs,
        eq(guardConfigs.userId, notificationConfigs.userId)
      )
      .innerJoin(
        siapkerjaAccounts,
        eq(siapkerjaAccounts.userId, notificationConfigs.userId)
      )
      .leftJoin(
        clockInReminderStates,
        and(
          eq(clockInReminderStates.userId, notificationConfigs.userId),
          eq(clockInReminderStates.localDate, localDate)
        )
      )
      .where(
        and(
          eq(notificationConfigs.remindBeforeGuard, true),
          isNotNull(notificationConfigs.telegramChatId),
          isNull(clockInReminderStates.clockedInDetectedAt)
        )
      )
      .orderBy(asc(notificationConfigs.userId));

    return rows
      .filter(
        (row): row is typeof row & { telegramChatId: string } =>
          row.telegramChatId !== null
      )
      .map((row) => ({
        userId: row.userId,
        telegramChatId: row.telegramChatId,
        leadMinutes: row.leadMinutes,
        intervalMinutes: row.intervalMinutes,
        autoAbsen: row.autoAbsen,
        clockInTime: row.clockInTime,
        offDays: row.offDays,
        lastNotifiedAt: row.lastNotifiedAt ?? null,
        sentCount: row.sentCount ?? 0,
      }));
  }

  async function runLockedTick(now: Date): Promise<void> {
    if (!channel.isConfigured()) {
      return;
    }

    const localTime = getJakartaLocalDateTime(now);
    await withAdvisoryLock(
      db,
      ADVISORY_LOCK_NAMESPACE,
      ADVISORY_LOCK_ID,
      async () => {
        const candidates = await loadCandidates(localTime.date);
        for (const candidate of candidates) {
          try {
            await processCandidate(candidate, localTime, now);
          } catch (error) {
            console.error(
              `[notifications] reminder tick failed for user ${candidate.userId}:`,
              error
            );
          }
        }
      }
    );
  }

  async function tick(now = new Date()): Promise<void> {
    if (!channel.isConfigured()) {
      return;
    }
    if (activeTick) {
      return activeTick;
    }

    const runningTick = runLockedTick(now);
    activeTick = runningTick;
    try {
      await runningTick;
    } finally {
      activeTick = undefined;
    }
  }

  function start(): void {
    if (interval !== undefined) {
      return;
    }
    if (!channel.isConfigured()) {
      console.log(
        '[notifications] TELEGRAM_BOT_TOKEN is unset; reminder scheduler stays idle'
      );
      return;
    }

    void tick().catch((error: unknown) => {
      console.error('[notifications] reminder scheduler tick failed', error);
    });
    interval = setInterval(() => {
      void tick().catch((error: unknown) => {
        console.error('[notifications] reminder scheduler tick failed', error);
      });
    }, tickIntervalMs);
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
