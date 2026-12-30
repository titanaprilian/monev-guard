import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { describe, expect, it, vi } from 'vitest';
import type {
  AutoClockInResult,
  AutoClockInRunner,
  ClockInOutcome,
  TodayAttendanceStatus,
} from '@repo/contracts';
import {
  clockInLogs,
  guardConfigs,
  notificationConfigs,
  siapkerjaAccounts,
  users,
} from '@repo/db';
import { createAutoAbsenScheduler } from '@/modules/auto-absen-scheduler';
import {
  createNotificationsService,
  createReminderScheduler,
  type TelegramChannel,
} from '@/modules/notifications';
import { db } from '../../utils/db';

const CREATED_AT = new Date('2026-12-30T00:00:00.000Z');
const LOCAL_DATE = '2026-12-30';

async function seedUser(input: {
  userId: string;
  clockInTime?: string;
  telegramChatId?: string | null;
  notifyAutoAbsenOutcome?: boolean;
  remindBeforeGuard?: boolean;
}) {
  await db.insert(users).values({
    id: input.userId,
    name: `Outcome User ${input.userId}`,
    email: `outcome-${input.userId}@example.com`,
    passwordHash: 'test-hash',
    createdAt: CREATED_AT,
  });

  await db.insert(guardConfigs).values({
    userId: input.userId,
    autoAbsen: true,
    clockInTime: input.clockInTime ?? '17:00',
    offDays: ['saturday', 'sunday'],
    skipNationalHolidays: true,
    createdAt: CREATED_AT,
    updatedAt: CREATED_AT,
  });

  await db.insert(notificationConfigs).values({
    userId: input.userId,
    telegramChatId:
      input.telegramChatId === undefined
        ? `chat-${input.userId}`
        : input.telegramChatId,
    remindBeforeGuard: input.remindBeforeGuard ?? true,
    notifyAutoAbsenOutcome: input.notifyAutoAbsenOutcome ?? true,
    leadMinutes: 180,
    intervalMinutes: 30,
    createdAt: CREATED_AT,
    updatedAt: CREATED_AT,
  });

  await db.insert(siapkerjaAccounts).values({
    userId: input.userId,
    siapkerjaUsername: `user-${input.userId}`,
    encryptedPassword: 'encrypted-password',
    lastVerifiedAt: CREATED_AT,
    fullname: `User ${input.userId}`,
    participantId: `participant-${input.userId}`,
    createdAt: CREATED_AT,
    updatedAt: CREATED_AT,
  });
}

function createChannelMock(configured = true): TelegramChannel & {
  sendMessage: ReturnType<typeof vi.fn<TelegramChannel['sendMessage']>>;
} {
  return {
    channel: 'telegram',
    isConfigured: vi.fn(() => configured),
    getBotUsername: vi.fn(async () => 'MonevGuardBot'),
    sendMessage: vi.fn<TelegramChannel['sendMessage']>(async () => ({
      status: 'sent',
    })),
    getUpdates: vi.fn(async () => ({ ok: true as const, updates: [] })),
  };
}

async function logAutoResult(
  userId: string,
  outcome: ClockInOutcome,
  reason: string | null,
  monevAttendanceId: string | null = null
): Promise<AutoClockInResult> {
  const log = {
    id: randomUUID(),
    userId,
    date: LOCAL_DATE,
    mode: 'auto' as const,
    outcome,
    reason,
    logRotationEntryId: null,
    monevAttendanceId,
    createdAt: new Date(`${LOCAL_DATE}T10:00:00.000Z`),
  };
  await db.insert(clockInLogs).values(log);
  return { kind: 'logged', outcome, log };
}

function setupHarness(
  runImpl: AutoClockInRunner['run'],
  channelConfigured = true
) {
  const channel = createChannelMock(channelConfigured);
  const notifications = createNotificationsService(db, { channel });
  const runner = { run: vi.fn<AutoClockInRunner['run']>(runImpl) };
  const scheduler = createAutoAbsenScheduler({
    db,
    runner,
    onOutcome: (event) => notifications.notifyAutoAbsenOutcome(event),
  });
  return { channel, notifications, runner, scheduler };
}

describe('auto-absen outcome Telegram alerts integration', () => {
  it('sends a Telegram alert with date and confirmation ID when auto-absen succeeds', async () => {
    await seedUser({ userId: 'u-success' });
    const { channel, scheduler } = setupHarness(async (userId) =>
      logAutoResult(userId, 'succeeded', null, 'att-9876')
    );

    await scheduler.tick(new Date('2026-12-30T10:00:00.000Z'));
    await scheduler.stop();

    expect(channel.sendMessage).toHaveBeenCalledTimes(1);
    const [chatId, text] = channel.sendMessage.mock.calls[0]!;
    expect(chatId).toBe('chat-u-success');
    expect(text).toContain('Auto-Absen succeeded');
    expect(text).toContain(`Date: ${LOCAL_DATE}`);
    expect(text).toContain('Confirmation ID: att-9876');
  });

  it.each([
    ['siapkerja_auth_failed', 'SiapKerja authentication failed'],
    ['queue_empty', 'log rotation queue is empty'],
    ['location_missing', 'Clock-in location is missing'],
  ] as const)(
    'sends an alert explaining actionable blocker %s',
    async (reason, expectedPhrase) => {
      const userId = `u-blocker-${reason}`;
      await seedUser({ userId });
      const { channel, scheduler } = setupHarness(async (id) =>
        logAutoResult(id, 'failed', reason)
      );

      await scheduler.tick(new Date('2026-12-30T10:00:00.000Z'));
      await scheduler.stop();

      expect(channel.sendMessage).toHaveBeenCalledTimes(1);
      const [chatId, text] = channel.sendMessage.mock.calls[0]!;
      expect(chatId).toBe(`chat-${userId}`);
      expect(text).toContain('Auto-Absen failed');
      expect(text).toContain(`Date: ${LOCAL_DATE}`);
      expect(text).toContain(expectedPhrase);
    }
  );

  it.each(['off_day', 'national_holiday', 'already_clocked_in'] as const)(
    'stays silent on expected skip %s',
    async (reason) => {
      const userId = `u-skip-${reason}`;
      await seedUser({ userId });
      const { channel, scheduler } = setupHarness(async (id) =>
        logAutoResult(id, 'skipped', reason)
      );

      await scheduler.tick(new Date('2026-12-30T10:00:00.000Z'));
      await scheduler.stop();

      expect(channel.sendMessage).not.toHaveBeenCalled();
    }
  );

  it('stays silent during intermediate retries and alerts once retries are exhausted', async () => {
    await seedUser({ userId: 'u-retry-exhaust' });
    const { channel, scheduler } = setupHarness(async () => ({
      kind: 'retry',
      reason: 'monev_unavailable',
      date: LOCAL_DATE,
    }));

    // Attempt 1 (17:00 WIB) -> intermediate retry
    await scheduler.tick(new Date('2026-12-30T10:00:00.000Z'));
    await scheduler.stop();
    expect(channel.sendMessage).not.toHaveBeenCalled();

    // Attempt 2 (17:20 WIB) -> intermediate retry
    await scheduler.tick(new Date('2026-12-30T10:20:00.000Z'));
    await scheduler.stop();
    expect(channel.sendMessage).not.toHaveBeenCalled();

    // Attempt 3 (17:40 WIB) -> exhausted
    await scheduler.tick(new Date('2026-12-30T10:40:00.000Z'));
    await scheduler.stop();
    expect(channel.sendMessage).toHaveBeenCalledTimes(1);
    expect(channel.sendMessage.mock.calls[0]![1]).toContain(
      'remained unavailable after all retry attempts'
    );
  });

  it('suppresses outcome alerts when notifyAutoAbsenOutcome is false while keeping pre-guard reminders active', async () => {
    await seedUser({
      userId: 'u-outcome-off',
      clockInTime: '17:00',
      notifyAutoAbsenOutcome: false,
      remindBeforeGuard: true,
    });
    const channel = createChannelMock();
    const notifications = createNotificationsService(db, { channel });
    const autoAbsenScheduler = createAutoAbsenScheduler({
      db,
      runner: {
        run: vi.fn(async (userId) =>
          logAutoResult(userId, 'succeeded', null, 'att-1')
        ),
      },
      onOutcome: (event) => notifications.notifyAutoAbsenOutcome(event),
    });
    const reminderScheduler = createReminderScheduler({
      db,
      channel,
      attendance: {
        getTodayStatus: vi.fn<() => Promise<TodayAttendanceStatus>>(
          async () => ({
            status: 'not_yet_absent',
            date: LOCAL_DATE,
            clockInTime: '17:00',
          })
        ),
      },
    });

    // 15:00 WIB -> pre-guard reminder fires
    await reminderScheduler.tick(new Date('2026-12-30T08:00:00.000Z'));
    expect(channel.sendMessage).toHaveBeenCalledTimes(1);
    expect(channel.sendMessage.mock.calls[0]![1]).toContain(
      'Clock-in reminder #1'
    );

    // 17:00 WIB -> auto-absen succeeds, outcome alert suppressed
    await autoAbsenScheduler.tick(new Date('2026-12-30T10:00:00.000Z'));
    await autoAbsenScheduler.stop();
    expect(channel.sendMessage).toHaveBeenCalledTimes(1);
  });

  it('no-ops cleanly when TELEGRAM_BOT_TOKEN is unset', async () => {
    await seedUser({ userId: 'u-unconfigured' });
    const { channel, scheduler } = setupHarness(
      async (userId) => logAutoResult(userId, 'succeeded', null, 'att-2'),
      false
    );

    await scheduler.tick(new Date('2026-12-30T10:00:00.000Z'));
    await scheduler.stop();

    expect(channel.sendMessage).not.toHaveBeenCalled();
    const logs = await db
      .select()
      .from(clockInLogs)
      .where(eq(clockInLogs.userId, 'u-unconfigured'));
    expect(logs).toHaveLength(1);
    expect(logs[0]?.outcome).toBe('succeeded');
  });

  it('isolates transient Telegram errors, unlinks on 403, and does not throw into auto-absen', async () => {
    await seedUser({ userId: 'u-a-blocked' });
    await seedUser({ userId: 'u-b-5xx' });
    const { channel, scheduler } = setupHarness(async (userId) =>
      logAutoResult(userId, 'succeeded', null, `att-${userId}`)
    );

    channel.sendMessage.mockImplementation(async (chatId) => {
      if (chatId === 'chat-u-a-blocked') {
        return { status: 'blocked', description: 'Forbidden: bot blocked' };
      }
      return {
        status: 'failed',
        statusCode: 503,
        description: 'Service Unavailable',
        retryable: true,
      };
    });

    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    try {
      await scheduler.tick(new Date('2026-12-30T10:00:00.000Z'));
      await scheduler.stop();
    } finally {
      warnSpy.mockRestore();
      errorSpy.mockRestore();
    }

    const [blockedCfg] = await db
      .select()
      .from(notificationConfigs)
      .where(eq(notificationConfigs.userId, 'u-a-blocked'));
    expect(blockedCfg?.telegramChatId).toBeNull();

    const [transientCfg] = await db
      .select()
      .from(notificationConfigs)
      .where(eq(notificationConfigs.userId, 'u-b-5xx'));
    expect(transientCfg?.telegramChatId).toBe('chat-u-b-5xx');

    const logs = await db.select().from(clockInLogs);
    expect(logs).toHaveLength(2);
  });

  it('does not delay auto-absen execution when Telegram delivery is slow', async () => {
    await seedUser({ userId: 'u-slow-1' });
    await seedUser({ userId: 'u-slow-2' });
    const { channel, runner, scheduler } = setupHarness(async (userId) =>
      logAutoResult(userId, 'succeeded', null, `att-${userId}`)
    );

    let releaseTelegram!: () => void;
    const telegramGate = new Promise<void>((resolve) => {
      releaseTelegram = resolve;
    });

    channel.sendMessage.mockImplementation(async () => {
      await telegramGate;
      return { status: 'sent' };
    });

    await scheduler.tick(new Date('2026-12-30T10:00:00.000Z'));

    expect(runner.run).toHaveBeenCalledTimes(2);
    releaseTelegram();
    await scheduler.stop();
    expect(channel.sendMessage).toHaveBeenCalledTimes(2);
  });
});
