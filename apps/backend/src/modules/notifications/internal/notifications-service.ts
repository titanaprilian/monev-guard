import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { and, eq, gt, isNull } from 'drizzle-orm';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import {
  DEFAULT_NOTIFICATION_INTERVAL_MINUTES,
  DEFAULT_NOTIFICATION_LEAD_MINUTES,
  InvalidNotificationInputError,
  NOTIFICATION_INTERVAL_MINUTES_RANGE,
  NOTIFICATION_LEAD_MINUTES_RANGE,
  TELEGRAM_LINK_TOKEN_TTL_MS,
  TelegramDeliveryBlockedError,
  TelegramDeliveryFailedError,
  TelegramNotConfiguredError,
  TelegramNotConnectedError,
  type AutoAbsenOutcomeEvent,
  type NotificationConfig,
  type NotificationsService,
  type SendTestNotificationResponse,
  type TelegramLinkResponse,
  type TelegramStartConsumeResult,
  type UpdateNotificationConfigInput,
} from '@repo/contracts';
import {
  notificationConfigs,
  telegramLinkTokens,
  type NotificationConfigRow,
} from '@repo/db';
import type { TelegramChannel } from './telegram-channel';
import { formatAutoAbsenOutcomeMessage } from './auto-absen-outcome';

function hashLinkToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

function generateLinkToken(): string {
  return randomBytes(24).toString('base64url');
}

function parseBoolean(value: unknown, field: string): boolean {
  if (typeof value !== 'boolean') {
    throw new InvalidNotificationInputError(`${field} must be true or false`);
  }
  return value;
}

function parseMinutesInRange(
  value: unknown,
  field: string,
  range: { readonly min: number; readonly max: number }
): number {
  if (typeof value !== 'number' || !Number.isInteger(value)) {
    throw new InvalidNotificationInputError(
      `${field} must be a whole number of minutes`
    );
  }
  if (value < range.min || value > range.max) {
    throw new InvalidNotificationInputError(
      `${field} must be between ${range.min} and ${range.max} minutes`
    );
  }
  return value;
}

function parseUpdateInput(
  input: UpdateNotificationConfigInput
): UpdateNotificationConfigInput {
  return {
    remindBeforeGuard: parseBoolean(
      input.remindBeforeGuard,
      'remindBeforeGuard'
    ),
    notifyAutoAbsenOutcome: parseBoolean(
      input.notifyAutoAbsenOutcome,
      'notifyAutoAbsenOutcome'
    ),
    leadMinutes: parseMinutesInRange(
      input.leadMinutes,
      'leadMinutes',
      NOTIFICATION_LEAD_MINUTES_RANGE
    ),
    intervalMinutes: parseMinutesInRange(
      input.intervalMinutes,
      'intervalMinutes',
      NOTIFICATION_INTERVAL_MINUTES_RANGE
    ),
  };
}

function toNotificationConfig(
  row: NotificationConfigRow | undefined,
  telegramConfigured: boolean
): NotificationConfig {
  const telegramChatId = row?.telegramChatId ?? null;
  return {
    telegramConfigured,
    telegramConnected: telegramChatId !== null,
    telegramChatId,
    remindBeforeGuard: row?.remindBeforeGuard ?? true,
    notifyAutoAbsenOutcome: row?.notifyAutoAbsenOutcome ?? true,
    leadMinutes: row?.leadMinutes ?? DEFAULT_NOTIFICATION_LEAD_MINUTES,
    intervalMinutes:
      row?.intervalMinutes ?? DEFAULT_NOTIFICATION_INTERVAL_MINUTES,
  };
}

export interface CreateNotificationsServiceDeps {
  channel: TelegramChannel;
  now?: () => Date;
}

export function createNotificationsServiceInternal<
  THKT extends PgQueryResultHKT,
  TSchema extends Record<string, unknown> = Record<string, unknown>,
>(
  db: PgDatabase<THKT, TSchema>,
  deps: CreateNotificationsServiceDeps
): NotificationsService {
  const { channel } = deps;
  const now = deps.now ?? (() => new Date());

  async function clearTelegramChatId(userId: string): Promise<void> {
    await db
      .update(notificationConfigs)
      .set({
        telegramChatId: null,
        updatedAt: now(),
      })
      .where(eq(notificationConfigs.userId, userId));
  }

  return {
    async getConfig(userId: string): Promise<NotificationConfig> {
      const [row] = await db
        .select()
        .from(notificationConfigs)
        .where(eq(notificationConfigs.userId, userId));

      return toNotificationConfig(row, channel.isConfigured());
    },

    async updateConfig(
      userId: string,
      input: UpdateNotificationConfigInput
    ): Promise<NotificationConfig> {
      const parsed = parseUpdateInput(input);
      const timestamp = now();

      const [row] = await db
        .insert(notificationConfigs)
        .values({
          userId,
          ...parsed,
          createdAt: timestamp,
          updatedAt: timestamp,
        })
        .onConflictDoUpdate({
          target: notificationConfigs.userId,
          set: {
            ...parsed,
            updatedAt: timestamp,
          },
        })
        .returning();

      if (!row) {
        throw new Error('failed to persist notification configuration');
      }

      return toNotificationConfig(row, channel.isConfigured());
    },

    async createTelegramLink(userId: string): Promise<TelegramLinkResponse> {
      if (!channel.isConfigured()) {
        throw new TelegramNotConfiguredError();
      }

      const username = await channel.getBotUsername();
      if (!username) {
        throw new TelegramDeliveryFailedError(
          'failed to resolve Telegram bot username'
        );
      }

      const rawToken = generateLinkToken();
      const timestamp = now();
      const expiresAt = new Date(
        timestamp.getTime() + TELEGRAM_LINK_TOKEN_TTL_MS
      );

      await db.insert(telegramLinkTokens).values({
        id: randomUUID(),
        userId,
        tokenHash: hashLinkToken(rawToken),
        expiresAt,
        usedAt: null,
        createdAt: timestamp,
      });

      return {
        deepLink: `https://t.me/${username}?start=${rawToken}`,
        expiresAt: expiresAt.toISOString(),
      };
    },

    async disconnectTelegram(userId: string): Promise<NotificationConfig> {
      await clearTelegramChatId(userId);
      return this.getConfig(userId);
    },

    async sendTestNotification(
      userId: string
    ): Promise<SendTestNotificationResponse> {
      if (!channel.isConfigured()) {
        throw new TelegramNotConfiguredError();
      }

      const [row] = await db
        .select()
        .from(notificationConfigs)
        .where(eq(notificationConfigs.userId, userId));

      if (!row?.telegramChatId) {
        throw new TelegramNotConnectedError();
      }

      const result = await channel.sendMessage(
        row.telegramChatId,
        'MonevGuard test notification: your Telegram connection is working.'
      );

      if (result.status === 'blocked') {
        console.warn(
          `[notifications] Telegram returned 403 for user ${userId}; unlinking chat`
        );
        await clearTelegramChatId(userId);
        throw new TelegramDeliveryBlockedError();
      }

      if (result.status === 'failed') {
        console.error(
          `[notifications] Telegram test delivery failed for user ${userId}:`,
          result.description
        );
        throw new TelegramDeliveryFailedError(
          'failed to deliver Telegram test notification'
        );
      }

      return { sent: true };
    },

    async consumeTelegramStartToken(
      token: string,
      chatId: string
    ): Promise<TelegramStartConsumeResult> {
      const trimmedToken = token.trim();
      const trimmedChatId = chatId.trim();
      if (!trimmedToken || !trimmedChatId) {
        return 'invalid_or_expired';
      }

      const tokenHash = hashLinkToken(trimmedToken);
      const timestamp = now();

      return db.transaction(async (tx) => {
        const [consumed] = await tx
          .update(telegramLinkTokens)
          .set({ usedAt: timestamp })
          .where(
            and(
              eq(telegramLinkTokens.tokenHash, tokenHash),
              isNull(telegramLinkTokens.usedAt),
              gt(telegramLinkTokens.expiresAt, timestamp)
            )
          )
          .returning({ userId: telegramLinkTokens.userId });

        if (!consumed) {
          return 'invalid_or_expired';
        }

        await tx
          .insert(notificationConfigs)
          .values({
            userId: consumed.userId,
            telegramChatId: trimmedChatId,
            createdAt: timestamp,
            updatedAt: timestamp,
          })
          .onConflictDoUpdate({
            target: notificationConfigs.userId,
            set: {
              telegramChatId: trimmedChatId,
              updatedAt: timestamp,
            },
          });

        return 'linked';
      });
    },

    async notifyAutoAbsenOutcome(event: AutoAbsenOutcomeEvent): Promise<void> {
      if (!channel.isConfigured()) {
        return;
      }

      const message = formatAutoAbsenOutcomeMessage(event);
      if (message === null) {
        return;
      }

      try {
        const [row] = await db
          .select({
            telegramChatId: notificationConfigs.telegramChatId,
            notifyAutoAbsenOutcome: notificationConfigs.notifyAutoAbsenOutcome,
          })
          .from(notificationConfigs)
          .where(eq(notificationConfigs.userId, event.userId));

        if (!row?.telegramChatId || !row.notifyAutoAbsenOutcome) {
          return;
        }

        const result = await channel.sendMessage(row.telegramChatId, message);

        if (result.status === 'blocked') {
          console.warn(
            `[notifications] Telegram returned 403 for user ${event.userId}; unlinking chat`
          );
          await clearTelegramChatId(event.userId);
          return;
        }

        if (result.status === 'failed') {
          console.error(
            `[notifications] Auto-absen outcome delivery failed for user ${event.userId}:`,
            result.description
          );
        }
      } catch (error) {
        console.error(
          `[notifications] Auto-absen outcome notification failed for user ${event.userId}:`,
          error
        );
      }
    },
  };
}
