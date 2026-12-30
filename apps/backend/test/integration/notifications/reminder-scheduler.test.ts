import { and, eq } from 'drizzle-orm';
import { describe, expect, it, vi } from 'vitest';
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
  users,
} from '@repo/db';
import {
  createReminderScheduler,
  type TelegramChannel,
} from '@/modules/notifications';
import { db } from '../../utils/db';

const CREATED_AT = new Date('2026-12-30T00:00:00.000Z');
// 2026-12-30 is a Wednesday.
const LOCAL_DATE = '2026-12-30';

async function seedEligibleUser(input: {
  userId: string;
  autoAbsen?: boolean;
  clockInTime?: string;
  offDays?: Weekday[];
  remindBeforeGuard?: boolean;
  telegramChatId?: string | null;
  leadMinutes?: number;
  intervalMinutes?: number;
  connectSiapkerja?: boolean;
}) {
  await db.insert(users).values({
    id: input.userId,
    name: `Reminder User ${input.userId}`,
    email: `reminder-${input.userId}@example.com`,
    passwordHash: 'test-hash',
    createdAt: CREATED_AT,
  });

  await db.insert(guardConfigs).values({
    userId: input.userId,
    autoAbsen: input.autoAbsen ?? false,
    clockInTime: input.clockInTime ?? '17:00',
    offDays: input.offDays ?? ['saturday', 'sunday'],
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
    notifyAutoAbsenOutcome: true,
    leadMinutes: input.leadMinutes ?? 180,
    intervalMinutes: input.intervalMinutes ?? 30,
    createdAt: CREATED_AT,
    updatedAt: CREATED_AT,
  });

  if (input.connectSiapkerja ?? true) {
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
}

function createChannelMock(): TelegramChannel & {
  sendMessage: ReturnType<typeof vi.fn<TelegramChannel['sendMessage']>>;
} {
  return {
    channel: 'telegram',
    isConfigured: vi.fn(() => true),
    getBotUsername: vi.fn(async () => 'MonevGuardBot'),
    sendMessage: vi.fn<TelegramChannel['sendMessage']>(async () => ({
      status: 'sent',
    })),
    getUpdates: vi.fn(async () => ({ ok: true as const, updates: [] })),
  };
}

function notYetAbsent(clockInTime = '17:00'): TodayAttendanceStatus {
  return {
    status: 'not_yet_absent',
    date: LOCAL_DATE,
    clockInTime,
  };
}

function alreadyAbsent(): TodayAttendanceStatus {
  return {
    status: 'already_absent',
    date: LOCAL_DATE,
    attendance: {
      id: 'att-1',
      date: LOCAL_DATE,
      status: 'PRESENT',
      checkInTime: '13:55:00',
      checkOutTime: null,
      createdAt: '2026-12-30T06:55:00.000Z',
      approvalStatus: null,
      reviewedAt: null,
      leaveReason: null,
      latitude: null,
      longitude: null,
      dailyLog: null,
    },
    dailyLog: null,
  };
}

describe('reminderScheduler integration', () => {
  it('fires only inside [clockInTime - leadMinutes, clockInTime) and enforces intervalMinutes', async () => {
    await seedEligibleUser({
      userId: 'u-window',
      autoAbsen: false,
      clockInTime: '17:00',
      leadMinutes: 180,
      intervalMinutes: 30,
    });

    const channel = createChannelMock();
    const attendance = {
      getTodayStatus: vi.fn(async () => notYetAbsent('17:00')),
    };

    const scheduler = createReminderScheduler({
      db,
      channel,
      attendance,
    });

    // 13:59 WIB (06:59 UTC) — before window start (14:00 WIB)
    await scheduler.tick(new Date('2026-12-30T06:59:00.000Z'));
    expect(attendance.getTodayStatus).not.toHaveBeenCalled();
    expect(channel.sendMessage).not.toHaveBeenCalled();

    // 14:00 WIB (07:00 UTC) — inside window, first reminder (#1)
    await scheduler.tick(new Date('2026-12-30T07:00:00.000Z'));
    expect(channel.sendMessage).toHaveBeenCalledTimes(1);
    expect(channel.sendMessage).toHaveBeenLastCalledWith(
      'chat-u-window',
      expect.stringContaining('Clock-in reminder #1'),
      {
        buttons: [{ text: 'Open Monev Official', url: DEFAULT_MONEV_WEB_URL }],
      }
    );
    expect(channel.sendMessage.mock.calls[0]![1]).toContain('Auto-Absen: OFF');
    expect(channel.sendMessage.mock.calls[0]![1]).toContain('3h');

    // 14:29 WIB (07:29 UTC) — only 29m elapsed (< 30m)
    await scheduler.tick(new Date('2026-12-30T07:29:00.000Z'));
    expect(channel.sendMessage).toHaveBeenCalledTimes(1);
    expect(attendance.getTodayStatus).toHaveBeenCalledTimes(1);

    // Simulate backend restart mid-window with a new scheduler instance
    const restartedScheduler = createReminderScheduler({
      db,
      channel,
      attendance,
      monevWebUrl: 'https://monev.example.com',
    });

    // 14:30 WIB (07:30 UTC) — 30m elapsed, sends reminder #2 with overridden URL
    await restartedScheduler.tick(new Date('2026-12-30T07:30:00.000Z'));
    expect(channel.sendMessage).toHaveBeenCalledTimes(2);
    expect(channel.sendMessage).toHaveBeenLastCalledWith(
      'chat-u-window',
      expect.stringContaining('Clock-in reminder #2'),
      {
        buttons: [
          { text: 'Open Monev Official', url: 'https://monev.example.com' },
        ],
      }
    );
    expect(channel.sendMessage.mock.calls[1]![1]).toContain('2h 30m');

    // 17:00 WIB (10:00 UTC) — at clockInTime (window is half-open), must not send
    await restartedScheduler.tick(new Date('2026-12-30T10:00:00.000Z'));
    expect(channel.sendMessage).toHaveBeenCalledTimes(2);

    const [state] = await db
      .select()
      .from(clockInReminderStates)
      .where(
        and(
          eq(clockInReminderStates.userId, 'u-window'),
          eq(clockInReminderStates.localDate, LOCAL_DATE)
        )
      );
    expect(state?.sentCount).toBe(2);
    expect(state?.lastNotifiedAt?.toISOString()).toBe(
      '2026-12-30T07:30:00.000Z'
    );
    expect(state?.clockedInDetectedAt).toBeNull();
  });

  it('sends reminders when autoAbsen is true and skips off days, holidays, disabled config, unlinked chat, and disconnected SiapKerja', async () => {
    await seedEligibleUser({ userId: 'u-auto-on', autoAbsen: true });
    await seedEligibleUser({ userId: 'u-off-day', offDays: ['wednesday'] });
    await seedEligibleUser({ userId: 'u-holiday' });
    await seedEligibleUser({ userId: 'u-disabled', remindBeforeGuard: false });
    await seedEligibleUser({ userId: 'u-no-chat', telegramChatId: null });
    await seedEligibleUser({
      userId: 'u-no-siapkerja',
      connectSiapkerja: false,
    });

    const channel = createChannelMock();
    const attendance = {
      getTodayStatus: vi.fn(async (userId: string) => {
        if (userId === 'u-holiday') {
          return {
            status: 'holiday' as const,
            date: LOCAL_DATE,
            holiday: {
              id: 'hol-1',
              date: LOCAL_DATE,
              name: 'Test Holiday',
              type: 'NATIONAL',
              isNational: true,
            },
          };
        }
        return notYetAbsent('17:00');
      }),
    };

    const scheduler = createReminderScheduler({ db, channel, attendance });
    await scheduler.tick(new Date('2026-12-30T08:00:00.000Z'));

    expect(channel.sendMessage).toHaveBeenCalledTimes(1);
    expect(channel.sendMessage).toHaveBeenCalledWith(
      'chat-u-auto-on',
      expect.stringContaining('Auto-Absen: ON'),
      expect.anything()
    );
    expect(attendance.getTodayStatus).toHaveBeenCalledWith('u-auto-on');
    expect(attendance.getTodayStatus).toHaveBeenCalledWith('u-holiday');
    expect(attendance.getTodayStatus).not.toHaveBeenCalledWith('u-off-day');
    expect(attendance.getTodayStatus).not.toHaveBeenCalledWith(
      'u-no-siapkerja'
    );
  });

  it('records clocked_in_detected_at and stops querying Monev or sending reminders for the rest of the day', async () => {
    await seedEligibleUser({ userId: 'u-clocked-in', intervalMinutes: 15 });

    const channel = createChannelMock();
    const attendance = {
      getTodayStatus: vi
        .fn<() => Promise<TodayAttendanceStatus>>()
        .mockResolvedValueOnce(notYetAbsent('17:00'))
        .mockResolvedValueOnce(alreadyAbsent()),
    };

    const scheduler = createReminderScheduler({ db, channel, attendance });

    await scheduler.tick(new Date('2026-12-30T07:00:00.000Z'));
    expect(channel.sendMessage).toHaveBeenCalledTimes(1);

    await scheduler.tick(new Date('2026-12-30T07:15:00.000Z'));
    expect(attendance.getTodayStatus).toHaveBeenCalledTimes(2);
    expect(channel.sendMessage).toHaveBeenCalledTimes(1);

    // Subsequent tick must not call Monev or Telegram again
    await scheduler.tick(new Date('2026-12-30T08:00:00.000Z'));
    expect(attendance.getTodayStatus).toHaveBeenCalledTimes(2);
    expect(channel.sendMessage).toHaveBeenCalledTimes(1);

    const [state] = await db
      .select()
      .from(clockInReminderStates)
      .where(
        and(
          eq(clockInReminderStates.userId, 'u-clocked-in'),
          eq(clockInReminderStates.localDate, LOCAL_DATE)
        )
      );
    expect(state?.sentCount).toBe(1);
    expect(state?.clockedInDetectedAt?.toISOString()).toBe(
      '2026-12-30T07:15:00.000Z'
    );
  });

  it('retries transient errors next tick and unlinks telegramChatId on 403 blocked', async () => {
    await seedEligibleUser({ userId: 'u-transient', intervalMinutes: 30 });
    await seedEligibleUser({ userId: 'u-blocked', intervalMinutes: 30 });

    const channel = createChannelMock();
    channel.sendMessage.mockImplementation(async (target) => {
      if (target === 'chat-u-blocked') {
        return { status: 'blocked', description: 'Forbidden: bot blocked' };
      }
      return { status: 'sent' };
    });

    const attendance = {
      getTodayStatus: vi
        .fn<(userId: string) => Promise<TodayAttendanceStatus>>()
        .mockImplementation(async (userId) => {
          if (userId === 'u-transient') {
            return {
              status: 'error',
              date: LOCAL_DATE,
              message: 'upstream timeout',
            };
          }
          return notYetAbsent('17:00');
        }),
    };

    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const scheduler = createReminderScheduler({ db, channel, attendance });

    await scheduler.tick(new Date('2026-12-30T07:00:00.000Z'));

    // Blocked user must be unlinked
    const [blockedConfig] = await db
      .select()
      .from(notificationConfigs)
      .where(eq(notificationConfigs.userId, 'u-blocked'));
    expect(blockedConfig?.telegramChatId).toBeNull();

    // Transient user recovers next tick
    attendance.getTodayStatus.mockResolvedValue(notYetAbsent('17:00'));
    await scheduler.tick(new Date('2026-12-30T07:01:00.000Z'));

    expect(channel.sendMessage).toHaveBeenCalledTimes(2);
    expect(channel.sendMessage).toHaveBeenLastCalledWith(
      'chat-u-transient',
      expect.stringContaining('Clock-in reminder #1'),
      expect.anything()
    );

    warnSpy.mockRestore();
  });
});
