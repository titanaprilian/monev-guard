import type {
  NotificationChannel,
  NotificationDeliveryResult,
  SendMessageOptions,
} from '@repo/contracts';

export type TelegramUpdateMessage = {
  chat?: { id?: number | string };
  text?: string;
};

export type TelegramUpdate = {
  update_id: number;
  message?: TelegramUpdateMessage;
};

export type TelegramGetUpdatesResult =
  | { ok: true; updates: TelegramUpdate[] }
  | { ok: false; statusCode?: number; description: string; retryable: boolean };

export interface TelegramChannel extends NotificationChannel {
  getBotUsername(): Promise<string | null>;
  getUpdates(
    offset: number | undefined,
    timeoutSeconds: number,
    signal?: AbortSignal
  ): Promise<TelegramGetUpdatesResult>;
}

export interface CreateTelegramChannelOptions {
  botToken?: string;
  botUsername?: string;
  baseUrl?: string;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}

type TelegramApiEnvelope<T> = {
  ok?: boolean;
  result?: T;
  error_code?: number;
  description?: string;
};

const DEFAULT_BASE_URL = 'https://api.telegram.org';
const DEFAULT_TIMEOUT_MS = 10_000;

function normalizeOptionalEnv(value: string | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed && trimmed.length > 0 ? trimmed : null;
}

function normalizeUsername(value: string | undefined): string | null {
  const cleaned = normalizeOptionalEnv(value);
  return cleaned ? cleaned.replace(/^@+/, '') : null;
}

function combineAbortSignals(
  timeoutMs: number,
  externalSignal?: AbortSignal
): { signal: AbortSignal; cleanup: () => void } {
  const controller = new AbortController();
  const timeout = setTimeout(() => {
    controller.abort(
      new Error(`Telegram API request timed out after ${timeoutMs}ms`)
    );
  }, timeoutMs);

  const onExternalAbort = () => {
    controller.abort(externalSignal?.reason);
  };

  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort(externalSignal.reason);
    } else {
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }

  return {
    signal: controller.signal,
    cleanup: () => {
      clearTimeout(timeout);
      externalSignal?.removeEventListener('abort', onExternalAbort);
    },
  };
}

function isAbortError(error: unknown): boolean {
  return error instanceof Error && error.name === 'AbortError';
}

function errorDescription(error: unknown): string {
  if (error instanceof Error && error.message.trim().length > 0) {
    return error.message;
  }
  return 'network error contacting Telegram API';
}

function classifyHttpError(
  status: number,
  description: string
): NotificationDeliveryResult {
  if (status === 403) {
    return { status: 'blocked', description };
  }
  return {
    status: 'failed',
    statusCode: status,
    description,
    retryable: status >= 500 || status === 429,
  };
}

export function createTelegramChannelInternal(
  options: CreateTelegramChannelOptions = {}
): TelegramChannel {
  const token = normalizeOptionalEnv(options.botToken);
  const configuredUsername = normalizeUsername(options.botUsername);
  const baseUrl = (options.baseUrl ?? DEFAULT_BASE_URL).replace(/\/+$/, '');
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const fetchImpl = options.fetchImpl ?? fetch;

  let cachedUsername: string | null = configuredUsername;

  function endpoint(method: string): string {
    return `${baseUrl}/bot${token}/${method}`;
  }

  async function callApi<T>(
    method: string,
    body: Record<string, unknown> | undefined,
    requestTimeoutMs: number,
    externalSignal?: AbortSignal
  ): Promise<
    | { ok: true; result: T }
    | {
        ok: false;
        statusCode?: number;
        description: string;
        retryable: boolean;
      }
  > {
    if (!token) {
      return {
        ok: false,
        description: 'Telegram bot is not configured on the server',
        retryable: false,
      };
    }

    const { signal, cleanup } = combineAbortSignals(
      requestTimeoutMs,
      externalSignal
    );

    try {
      const response = await fetchImpl(endpoint(method), {
        method: body ? 'POST' : 'GET',
        headers: body ? { 'Content-Type': 'application/json' } : undefined,
        body: body ? JSON.stringify(body) : undefined,
        signal,
      });

      const payload = (await response
        .json()
        .catch(() => ({}))) as TelegramApiEnvelope<T>;

      if (!response.ok || payload.ok === false) {
        const statusCode = payload.error_code ?? response.status;
        const description =
          payload.description ??
          `Telegram API returned HTTP ${response.status}`;
        return {
          ok: false,
          statusCode,
          description,
          retryable: statusCode >= 500 || statusCode === 429,
        };
      }

      return { ok: true, result: payload.result as T };
    } catch (error) {
      if (externalSignal?.aborted || isAbortError(error)) {
        return {
          ok: false,
          description: 'Telegram API request aborted',
          retryable: true,
        };
      }
      return {
        ok: false,
        description: errorDescription(error),
        retryable: true,
      };
    } finally {
      cleanup();
    }
  }

  return {
    channel: 'telegram',

    isConfigured(): boolean {
      return token !== null;
    },

    async getBotUsername(): Promise<string | null> {
      if (!token) {
        return null;
      }
      if (cachedUsername) {
        return cachedUsername;
      }

      const response = await callApi<{ username?: string }>(
        'getMe',
        undefined,
        timeoutMs
      );
      if (!response.ok) {
        console.error(
          '[notifications] failed to resolve Telegram bot username:',
          response.description
        );
        return null;
      }

      const resolved = normalizeUsername(response.result?.username);
      if (resolved) {
        cachedUsername = resolved;
      }
      return resolved;
    },

    async sendMessage(
      target: string,
      text: string,
      sendOptions?: SendMessageOptions
    ): Promise<NotificationDeliveryResult> {
      const body: Record<string, unknown> = { chat_id: target, text };
      if (sendOptions?.buttons && sendOptions.buttons.length > 0) {
        body.reply_markup = {
          inline_keyboard: sendOptions.buttons.map((button) => [
            { text: button.text, url: button.url },
          ]),
        };
      }

      const response = await callApi<unknown>('sendMessage', body, timeoutMs);

      if (response.ok) {
        return { status: 'sent' };
      }

      if (response.statusCode !== undefined) {
        return classifyHttpError(response.statusCode, response.description);
      }

      return {
        status: 'failed',
        description: response.description,
        retryable: response.retryable,
      };
    },

    async getUpdates(
      offset: number | undefined,
      timeoutSeconds: number,
      signal?: AbortSignal
    ): Promise<TelegramGetUpdatesResult> {
      const body: Record<string, unknown> = {
        timeout: timeoutSeconds,
        allowed_updates: ['message'],
      };
      if (offset !== undefined) {
        body.offset = offset;
      }

      const requestTimeoutMs = (timeoutSeconds + 10) * 1000;
      const response = await callApi<TelegramUpdate[]>(
        'getUpdates',
        body,
        requestTimeoutMs,
        signal
      );

      if (!response.ok) {
        return response;
      }

      return {
        ok: true,
        updates: Array.isArray(response.result) ? response.result : [],
      };
    },
  };
}
