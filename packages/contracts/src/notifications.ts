import type { ClockInOutcome } from './clock-in';

export const NOTIFICATION_LEAD_MINUTE_PRESETS = [60, 120, 180, 240] as const;

export const NOTIFICATION_INTERVAL_MINUTE_PRESETS = [15, 30, 45, 60] as const;

export const NOTIFICATION_LEAD_MINUTES_RANGE = { min: 15, max: 360 } as const;

export const NOTIFICATION_INTERVAL_MINUTES_RANGE = {
  min: 5,
  max: 180,
} as const;

export const DEFAULT_NOTIFICATION_LEAD_MINUTES = 180;

export const DEFAULT_NOTIFICATION_INTERVAL_MINUTES = 30;

export const TELEGRAM_LINK_TOKEN_TTL_MS = 10 * 60 * 1000;

export const DEFAULT_MONEV_WEB_URL = 'https://monev.maganghub.kemnaker.go.id';

export type NotificationButton = {
  text: string;
  url: string;
};

export type SendMessageOptions = {
  buttons?: readonly NotificationButton[];
};

export type NotificationConfig = {
  telegramConfigured: boolean;
  telegramConnected: boolean;
  telegramChatId: string | null;
  remindBeforeGuard: boolean;
  notifyAutoAbsenOutcome: boolean;
  leadMinutes: number;
  intervalMinutes: number;
};

export type UpdateNotificationConfigInput = {
  remindBeforeGuard: boolean;
  notifyAutoAbsenOutcome: boolean;
  leadMinutes: number;
  intervalMinutes: number;
};

export type TelegramLinkResponse = {
  deepLink: string;
  expiresAt: string;
};

export type SendTestNotificationResponse = {
  sent: true;
};

export type NotificationDeliveryResult =
  | { status: 'sent' }
  | { status: 'blocked'; description: string }
  | {
      status: 'failed';
      statusCode?: number;
      description: string;
      retryable: boolean;
    };

export interface NotificationChannel {
  readonly channel: 'telegram';
  isConfigured(): boolean;
  sendMessage(
    target: string,
    text: string,
    options?: SendMessageOptions
  ): Promise<NotificationDeliveryResult>;
}

export type TelegramStartConsumeResult = 'linked' | 'invalid_or_expired';

export type AutoAbsenOutcomeEvent = {
  userId: string;
  date: string;
  outcome: ClockInOutcome;
  reason: string | null;
  monevAttendanceId: string | null;
};

export interface NotificationsService {
  getConfig(userId: string): Promise<NotificationConfig>;
  updateConfig(
    userId: string,
    input: UpdateNotificationConfigInput
  ): Promise<NotificationConfig>;
  createTelegramLink(userId: string): Promise<TelegramLinkResponse>;
  disconnectTelegram(userId: string): Promise<NotificationConfig>;
  sendTestNotification(userId: string): Promise<SendTestNotificationResponse>;
  consumeTelegramStartToken(
    token: string,
    chatId: string
  ): Promise<TelegramStartConsumeResult>;
  notifyAutoAbsenOutcome(event: AutoAbsenOutcomeEvent): Promise<void>;
}

export class InvalidNotificationInputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InvalidNotificationInputError';
  }
}

export class TelegramNotConfiguredError extends Error {
  constructor(
    message: string = 'Telegram bot is not configured on the server'
  ) {
    super(message);
    this.name = 'TelegramNotConfiguredError';
  }
}

export class TelegramNotConnectedError extends Error {
  constructor(
    message: string = 'connect a Telegram chat before sending a test notification'
  ) {
    super(message);
    this.name = 'TelegramNotConnectedError';
  }
}

export class TelegramDeliveryBlockedError extends Error {
  constructor(
    message: string = 'Telegram bot is blocked; your Telegram chat has been unlinked'
  ) {
    super(message);
    this.name = 'TelegramDeliveryBlockedError';
  }
}

export class TelegramDeliveryFailedError extends Error {
  constructor(message: string = 'failed to deliver Telegram notification') {
    super(message);
    this.name = 'TelegramDeliveryFailedError';
  }
}
