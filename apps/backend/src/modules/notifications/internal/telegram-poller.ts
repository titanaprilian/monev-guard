import type { NotificationsService } from '@repo/contracts';
import type { TelegramChannel, TelegramUpdate } from './telegram-channel';

const START_COMMAND_RE = /^\/start(?:@[A-Za-z0-9_]+)?\s+(\S+)$/;
const DEFAULT_POLL_TIMEOUT_SECONDS = 25;
const DEFAULT_ERROR_BACKOFF_MS = 2_000;

export interface CreateTelegramPollerDeps {
  channel: TelegramChannel;
  service: NotificationsService;
  pollTimeoutSeconds?: number;
  errorBackoffMs?: number;
}

export interface TelegramPoller {
  start(): void;
  stop(): Promise<void>;
}

function parseStartCommand(text: string | undefined): string | null {
  if (!text) {
    return null;
  }
  const match = START_COMMAND_RE.exec(text.trim());
  return match?.[1] ?? null;
}

function abortableSleep(ms: number, signal: AbortSignal): Promise<void> {
  if (signal.aborted || ms <= 0) {
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      resolve();
    };
    signal.addEventListener('abort', onAbort, { once: true });
  });
}

export function createTelegramPollerInternal(
  deps: CreateTelegramPollerDeps
): TelegramPoller {
  const { channel, service } = deps;
  const pollTimeoutSeconds =
    deps.pollTimeoutSeconds ?? DEFAULT_POLL_TIMEOUT_SECONDS;
  const errorBackoffMs = deps.errorBackoffMs ?? DEFAULT_ERROR_BACKOFF_MS;

  let abortController: AbortController | null = null;
  let loopPromise: Promise<void> | null = null;
  let offset: number | undefined;

  async function handleUpdate(update: TelegramUpdate): Promise<void> {
    const chatId = update.message?.chat?.id;
    const token = parseStartCommand(update.message?.text);
    if (chatId === undefined || chatId === null || !token) {
      return;
    }

    const chatIdString = String(chatId);
    const outcome = await service.consumeTelegramStartToken(
      token,
      chatIdString
    );

    const replyText =
      outcome === 'linked'
        ? 'Telegram connected to MonevGuard. You can now send a test notification from /guard.'
        : 'This link is invalid or has expired. Generate a new connect link from /guard in MonevGuard.';

    const delivery = await channel.sendMessage(chatIdString, replyText);
    if (delivery.status === 'failed') {
      console.error(
        '[notifications] failed to send Telegram link reply:',
        delivery.description
      );
    }
  }

  async function pollLoop(signal: AbortSignal): Promise<void> {
    while (!signal.aborted) {
      try {
        const result = await channel.getUpdates(
          offset,
          pollTimeoutSeconds,
          signal
        );

        if (signal.aborted) {
          break;
        }

        if (!result.ok) {
          console.error(
            '[notifications] Telegram getUpdates failed:',
            result.description
          );
          await abortableSleep(errorBackoffMs, signal);
          continue;
        }

        for (const update of result.updates) {
          offset = update.update_id + 1;
          await handleUpdate(update);
          if (signal.aborted) {
            break;
          }
        }
      } catch (error) {
        if (signal.aborted) {
          break;
        }
        console.error('[notifications] Telegram poll loop error:', error);
        await abortableSleep(errorBackoffMs, signal);
      }
    }
  }

  return {
    start(): void {
      if (loopPromise) {
        return;
      }
      if (!channel.isConfigured()) {
        console.log(
          '[notifications] TELEGRAM_BOT_TOKEN is unset; Telegram poller stays idle'
        );
        return;
      }

      abortController = new AbortController();
      loopPromise = pollLoop(abortController.signal);
    },

    async stop(): Promise<void> {
      const controller = abortController;
      const loop = loopPromise;
      abortController = null;
      loopPromise = null;

      if (controller) {
        controller.abort();
      }
      if (loop) {
        await loop;
      }
    },
  };
}
