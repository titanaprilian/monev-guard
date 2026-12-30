import { describe, expect, it, vi } from 'vitest';
import type { DbClient } from '@repo/db';
import {
  createReminderScheduler,
  formatReminderMessage,
  type TelegramChannel,
} from '@/modules/notifications';

function createChannelMock(configured: boolean): TelegramChannel {
  return {
    channel: 'telegram',
    isConfigured: vi.fn(() => configured),
    getBotUsername: vi.fn(async () => 'MonevGuardBot'),
    sendMessage: vi.fn(async () => ({ status: 'sent' as const })),
    getUpdates: vi.fn(async () => ({ ok: true as const, updates: [] })),
  };
}

describe('formatReminderMessage', () => {
  it('formats reminder number, remaining hours and minutes, and Auto-Absen state', () => {
    const message = formatReminderMessage({
      reminderNumber: 2,
      clockInTime: '17:00',
      minutesRemaining: 150,
      autoAbsen: false,
    });

    expect(message).toContain('Clock-in reminder #2');
    expect(message).toContain('Time remaining until 17:00 WIB: 2h 30m');
    expect(message).toContain('Auto-Absen: OFF');
  });

  it('formats exact hours, minutes-only, and Auto-Absen ON cleanly', () => {
    const exactHours = formatReminderMessage({
      reminderNumber: 1,
      clockInTime: '18:00',
      minutesRemaining: 180,
      autoAbsen: true,
    });
    expect(exactHours).toContain('Time remaining until 18:00 WIB: 3h');
    expect(exactHours).toContain('Auto-Absen: ON');

    const minutesOnly = formatReminderMessage({
      reminderNumber: 3,
      clockInTime: '17:00',
      minutesRemaining: 25,
      autoAbsen: true,
    });
    expect(minutesOnly).toContain('Time remaining until 17:00 WIB: 25m');
  });
});

describe('createReminderScheduler lifecycle', () => {
  it('stays idle when Telegram channel is unconfigured', async () => {
    const channel = createChannelMock(false);
    const attendance = { getTodayStatus: vi.fn() };
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});

    const scheduler = createReminderScheduler({
      db: {} as DbClient,
      channel,
      attendance,
      tickIntervalMs: 50,
    });

    scheduler.start();
    await scheduler.tick(new Date('2026-12-30T08:00:00.000Z'));
    await scheduler.stop();

    expect(attendance.getTodayStatus).not.toHaveBeenCalled();
    expect(channel.sendMessage).not.toHaveBeenCalled();
    expect(logSpy).toHaveBeenCalledWith(
      '[notifications] TELEGRAM_BOT_TOKEN is unset; reminder scheduler stays idle'
    );

    logSpy.mockRestore();
  });
});
