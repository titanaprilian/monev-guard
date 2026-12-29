import { beforeAll, describe, expect, it, vi } from 'vitest';
import type {
  NotificationConfig,
  NotificationsService,
  TelegramLinkResponse,
} from '@repo/contracts';
import {
  createNotificationsService,
  type TelegramChannel,
} from '@/modules/notifications';
import { buildApp, request, type App } from '../../utils/app';
import { registerUser } from '../../utils/auth';
import { db, sql } from '../../utils/db';

function createFakeChannel(overrides: Partial<TelegramChannel> = {}) {
  const sendMessage = vi.fn<TelegramChannel['sendMessage']>(async () => ({
    status: 'sent' as const,
  }));
  return {
    channel: 'telegram' as const,
    isConfigured: vi.fn(() => true),
    getBotUsername: vi.fn(async () => 'monev_guard_bot'),
    sendMessage,
    getUpdates: vi.fn<TelegramChannel['getUpdates']>(async () => ({
      ok: true as const,
      updates: [],
    })),
    ...overrides,
  };
}

describe('notifications HTTP + Postgres integration', () => {
  let unconfiguredApp: App;

  beforeAll(async () => {
    unconfiguredApp = await buildApp();
  });

  it('requires authentication on /notifications endpoints', async () => {
    const res = await request(unconfiguredApp, { path: '/notifications' });
    expect(res.status).toBe(401);
  });

  it('returns default config and degrades gracefully when TELEGRAM_BOT_TOKEN is unset', async () => {
    const { accessToken } = await registerUser(unconfiguredApp);
    const headers = { Authorization: `Bearer ${accessToken}` };

    const getRes = await request(unconfiguredApp, {
      path: '/notifications',
      headers,
    });
    expect(getRes.status).toBe(200);
    expect((getRes.body as { data: NotificationConfig }).data).toEqual({
      telegramConfigured: false,
      telegramConnected: false,
      telegramChatId: null,
      remindBeforeGuard: true,
      notifyAutoAbsenOutcome: true,
      leadMinutes: 180,
      intervalMinutes: 30,
    });

    const linkRes = await request(unconfiguredApp, {
      method: 'POST',
      path: '/notifications/telegram/link',
      headers,
    });
    expect(linkRes.status).toBe(503);
    expect((linkRes.body as { error: { code: string } }).error.code).toBe(
      'TELEGRAM_NOT_CONFIGURED'
    );
  });

  it('persists notification preferences and enforces min/max bounds at API and DB layers', async () => {
    const { accessToken, user } = await registerUser(unconfiguredApp);
    const headers = { Authorization: `Bearer ${accessToken}` };

    const putRes = await request(unconfiguredApp, {
      method: 'PUT',
      path: '/notifications',
      headers,
      body: {
        remindBeforeGuard: false,
        notifyAutoAbsenOutcome: true,
        leadMinutes: 120,
        intervalMinutes: 45,
      },
    });
    expect(putRes.status).toBe(200);
    expect((putRes.body as { data: NotificationConfig }).data).toMatchObject({
      remindBeforeGuard: false,
      notifyAutoAbsenOutcome: true,
      leadMinutes: 120,
      intervalMinutes: 45,
    });

    const badLead = await request(unconfiguredApp, {
      method: 'PUT',
      path: '/notifications',
      headers,
      body: {
        remindBeforeGuard: true,
        notifyAutoAbsenOutcome: true,
        leadMinutes: 10,
        intervalMinutes: 30,
      },
    });
    expect(badLead.status).toBe(400);

    const badInterval = await request(unconfiguredApp, {
      method: 'PUT',
      path: '/notifications',
      headers,
      body: {
        remindBeforeGuard: true,
        notifyAutoAbsenOutcome: true,
        leadMinutes: 180,
        intervalMinutes: 200,
      },
    });
    expect(badInterval.status).toBe(400);

    await expect(
      sql`UPDATE notification_configs SET lead_minutes = 5 WHERE user_id = ${user.id}`
    ).rejects.toThrow();
    await expect(
      sql`UPDATE notification_configs SET interval_minutes = 2 WHERE user_id = ${user.id}`
    ).rejects.toThrow();
  });

  it('links via 10-minute one-time token, sends test notification, auto-unlinks on 403, and disconnects', async () => {
    const channel = createFakeChannel();
    let currentTime = new Date('2026-12-29T05:00:00.000Z');
    const notifications: NotificationsService = createNotificationsService(db, {
      channel,
      now: () => currentTime,
    });
    const app = await buildApp({ notifications });

    const { accessToken } = await registerUser(app);
    const headers = { Authorization: `Bearer ${accessToken}` };

    const linkRes = await request(app, {
      method: 'POST',
      path: '/notifications/telegram/link',
      headers,
    });
    expect(linkRes.status).toBe(200);
    const linkData = (linkRes.body as { data: TelegramLinkResponse }).data;
    const parsedUrl = new URL(linkData.deepLink);
    const token = parsedUrl.searchParams.get('start') ?? '';
    expect(parsedUrl.origin + parsedUrl.pathname).toBe(
      'https://t.me/monev_guard_bot'
    );
    expect(token.length).toBeGreaterThanOrEqual(20);
    expect(Date.parse(linkData.expiresAt) - currentTime.getTime()).toBe(
      10 * 60 * 1000
    );

    // Valid token links chatId
    expect(await notifications.consumeTelegramStartToken(token, '987654')).toBe(
      'linked'
    );
    // Reused token is rejected
    expect(await notifications.consumeTelegramStartToken(token, '111111')).toBe(
      'invalid_or_expired'
    );

    // Expired token is rejected
    const expiringRes = await request(app, {
      method: 'POST',
      path: '/notifications/telegram/link',
      headers,
    });
    const expiringToken =
      new URL(
        (expiringRes.body as { data: TelegramLinkResponse }).data.deepLink
      ).searchParams.get('start') ?? '';
    currentTime = new Date(currentTime.getTime() + 11 * 60 * 1000);
    expect(
      await notifications.consumeTelegramStartToken(expiringToken, '222222')
    ).toBe('invalid_or_expired');

    // Send test notification succeeds
    const testOk = await request(app, {
      method: 'POST',
      path: '/notifications/test',
      headers,
    });
    expect(testOk.status).toBe(200);
    expect(channel.sendMessage).toHaveBeenCalledWith(
      '987654',
      expect.stringMatching(/test notification/i)
    );

    // 403 Forbidden automatically unlinks telegramChatId
    vi.mocked(channel.sendMessage).mockResolvedValueOnce({
      status: 'blocked',
      description: 'Forbidden: bot was blocked by the user',
    });
    const testBlocked = await request(app, {
      method: 'POST',
      path: '/notifications/test',
      headers,
    });
    expect(testBlocked.status).toBe(409);

    const afterBlock = await request(app, {
      path: '/notifications',
      headers,
    });
    expect(
      (afterBlock.body as { data: NotificationConfig }).data
    ).toMatchObject({
      telegramConnected: false,
      telegramChatId: null,
    });

    // Re-link and disconnect manually
    const relinkRes = await request(app, {
      method: 'POST',
      path: '/notifications/telegram/link',
      headers,
    });
    const relinkToken =
      new URL(
        (relinkRes.body as { data: TelegramLinkResponse }).data.deepLink
      ).searchParams.get('start') ?? '';
    expect(
      await notifications.consumeTelegramStartToken(relinkToken, '555666')
    ).toBe('linked');

    const disconnectRes = await request(app, {
      method: 'DELETE',
      path: '/notifications/telegram',
      headers,
    });
    expect(disconnectRes.status).toBe(200);
    expect(
      (disconnectRes.body as { data: NotificationConfig }).data
    ).toMatchObject({
      telegramConnected: false,
      telegramChatId: null,
    });
  });
});
