import { describe, expect, it, vi } from 'vitest';
import { createTelegramChannel } from '@/modules/notifications';

describe('TelegramChannel', () => {
  it('stays unconfigured when bot token is missing or blank', async () => {
    const fetchMock = vi.fn<typeof fetch>();
    const channel = createTelegramChannel({
      botToken: '   ',
      fetchImpl: fetchMock,
    });

    expect(channel.isConfigured()).toBe(false);
    expect(await channel.getBotUsername()).toBeNull();
    expect(await channel.sendMessage('12345', 'hello')).toEqual({
      status: 'failed',
      description: 'Telegram bot is not configured on the server',
      retryable: false,
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('delivers messages and classifies 403, 5xx, and network errors', async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ ok: true, result: { message_id: 1 } }), {
          status: 200,
        })
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            ok: false,
            error_code: 403,
            description: 'Forbidden: bot was blocked by the user',
          }),
          { status: 403 }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            ok: false,
            error_code: 502,
            description: 'Bad Gateway',
          }),
          { status: 502 }
        )
      )
      .mockRejectedValueOnce(new Error('network reset'));

    const channel = createTelegramChannel({
      botToken: 'test-token',
      baseUrl: 'https://telegram.test',
      fetchImpl: fetchMock,
    });

    expect(channel.isConfigured()).toBe(true);
    expect(await channel.sendMessage('123', 'hi')).toEqual({ status: 'sent' });
    expect(await channel.sendMessage('123', 'hi')).toEqual({
      status: 'blocked',
      description: 'Forbidden: bot was blocked by the user',
    });
    expect(await channel.sendMessage('123', 'hi')).toEqual({
      status: 'failed',
      statusCode: 502,
      description: 'Bad Gateway',
      retryable: true,
    });
    expect(await channel.sendMessage('123', 'hi')).toEqual({
      status: 'failed',
      description: 'network reset',
      retryable: true,
    });
  });

  it('resolves and caches bot username via getMe or strips @ from configured value', async () => {
    const configured = createTelegramChannel({
      botToken: 'test-token',
      botUsername: '@MonevGuardBot',
    });
    expect(await configured.getBotUsername()).toBe('MonevGuardBot');

    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValue(
        new Response(
          JSON.stringify({ ok: true, result: { username: 'resolved_bot' } }),
          { status: 200 }
        )
      );
    const lazy = createTelegramChannel({
      botToken: 'test-token',
      fetchImpl: fetchMock,
    });

    expect(await lazy.getBotUsername()).toBe('resolved_bot');
    expect(await lazy.getBotUsername()).toBe('resolved_bot');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('requests getUpdates with offset and timeout', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          ok: true,
          result: [{ update_id: 9, message: { chat: { id: 42 }, text: 'ok' } }],
        }),
        { status: 200 }
      )
    );
    const channel = createTelegramChannel({
      botToken: 'test-token',
      fetchImpl: fetchMock,
    });

    const result = await channel.getUpdates(9, 25);
    expect(result).toEqual({
      ok: true,
      updates: [{ update_id: 9, message: { chat: { id: 42 }, text: 'ok' } }],
    });

    const [, init] = fetchMock.mock.calls[0]!;
    expect(JSON.parse(String(init?.body))).toEqual({
      offset: 9,
      timeout: 25,
      allowed_updates: ['message'],
    });
  });

  it('sends inline keyboard URL buttons when provided', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify({ ok: true, result: { message_id: 2 } }), {
        status: 200,
      })
    );
    const channel = createTelegramChannel({
      botToken: 'test-token',
      fetchImpl: fetchMock,
    });

    const result = await channel.sendMessage('12345', 'reminder text', {
      buttons: [
        {
          text: 'Open Monev Official',
          url: 'https://monev.maganghub.kemnaker.go.id',
        },
      ],
    });

    expect(result).toEqual({ status: 'sent' });
    const [, init] = fetchMock.mock.calls[0]!;
    expect(JSON.parse(String(init?.body))).toEqual({
      chat_id: '12345',
      text: 'reminder text',
      reply_markup: {
        inline_keyboard: [
          [
            {
              text: 'Open Monev Official',
              url: 'https://monev.maganghub.kemnaker.go.id',
            },
          ],
        ],
      },
    });
  });
});
