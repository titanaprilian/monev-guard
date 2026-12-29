import { describe, expect, it, vi } from 'vitest';
import type { NotificationsService } from '@repo/contracts';
import {
  createTelegramPoller,
  type TelegramChannel,
} from '@/modules/notifications';

function createMockChannel(overrides: Partial<TelegramChannel> = {}) {
  return {
    channel: 'telegram' as const,
    isConfigured: vi.fn(() => true),
    getBotUsername: vi.fn(async () => 'monev_bot'),
    sendMessage: vi.fn(async () => ({ status: 'sent' as const })),
    getUpdates: vi.fn(async () => ({ ok: true as const, updates: [] })),
    ...overrides,
  };
}

describe('TelegramPoller', () => {
  it('stays idle when Telegram bot is unconfigured', async () => {
    const channel = createMockChannel({ isConfigured: vi.fn(() => false) });
    const service = {} as NotificationsService;
    const poller = createTelegramPoller({ channel, service });

    poller.start();
    await poller.stop();

    expect(channel.getUpdates).not.toHaveBeenCalled();
  });

  it('consumes /start <token>, replies in Telegram, advances offset, and stops cleanly', async () => {
    let callCount = 0;
    const consumeTelegramStartToken = vi
      .fn<NotificationsService['consumeTelegramStartToken']>()
      .mockResolvedValueOnce('linked')
      .mockResolvedValueOnce('invalid_or_expired');

    const channel = createMockChannel({
      getUpdates: vi.fn<TelegramChannel['getUpdates']>(
        async (_offset, _timeout, signal) => {
          callCount += 1;
          if (callCount === 1) {
            return {
              ok: true as const,
              updates: [
                {
                  update_id: 10,
                  message: { chat: { id: 1001 }, text: '/start valid-token' },
                },
                {
                  update_id: 11,
                  message: { chat: { id: 1002 }, text: 'hello bot' },
                },
                {
                  update_id: 12,
                  message: {
                    chat: { id: 1003 },
                    text: '/start@monev_bot expired-token',
                  },
                },
              ],
            };
          }
          return await new Promise((resolve) => {
            signal?.addEventListener(
              'abort',
              () =>
                resolve({
                  ok: false as const,
                  description: 'aborted',
                  retryable: true,
                }),
              { once: true }
            );
          });
        }
      ),
    });

    const service = {
      consumeTelegramStartToken,
    } as unknown as NotificationsService;

    const poller = createTelegramPoller({
      channel,
      service,
      errorBackoffMs: 1,
    });
    poller.start();

    await vi.waitFor(() => {
      expect(channel.sendMessage).toHaveBeenCalledTimes(2);
    });
    await poller.stop();

    expect(consumeTelegramStartToken).toHaveBeenNthCalledWith(
      1,
      'valid-token',
      '1001'
    );
    expect(consumeTelegramStartToken).toHaveBeenNthCalledWith(
      2,
      'expired-token',
      '1003'
    );
    expect(channel.sendMessage).toHaveBeenNthCalledWith(
      1,
      '1001',
      expect.stringMatching(/connected/i)
    );
    expect(channel.sendMessage).toHaveBeenNthCalledWith(
      2,
      '1003',
      expect.stringMatching(/invalid or has expired/i)
    );
    expect(channel.getUpdates).toHaveBeenNthCalledWith(
      2,
      13,
      expect.any(Number),
      expect.any(AbortSignal)
    );
  });

  it('recovers from transient getUpdates failures without crashing', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    let calls = 0;

    const channel = createMockChannel({
      getUpdates: vi.fn<TelegramChannel['getUpdates']>(
        async (_offset, _timeout, signal) => {
          calls += 1;
          if (calls === 1) {
            return {
              ok: false as const,
              statusCode: 502,
              description: 'Bad Gateway',
              retryable: true,
            };
          }
          return await new Promise((resolve) => {
            signal?.addEventListener(
              'abort',
              () =>
                resolve({
                  ok: false as const,
                  description: 'aborted',
                  retryable: true,
                }),
              { once: true }
            );
          });
        }
      ),
    });

    const poller = createTelegramPoller({
      channel,
      service: {} as NotificationsService,
      errorBackoffMs: 1,
    });
    poller.start();

    await vi.waitFor(() => {
      expect(calls).toBeGreaterThanOrEqual(2);
    });
    await poller.stop();
    errorSpy.mockRestore();
  });
});
