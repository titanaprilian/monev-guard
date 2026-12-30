import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import type { NotificationsService } from '@repo/contracts';
import {
  createNotificationsServiceInternal,
  type CreateNotificationsServiceDeps,
} from './internal/notifications-service';
import {
  createTelegramChannelInternal,
  type CreateTelegramChannelOptions,
  type TelegramChannel,
} from './internal/telegram-channel';
import { formatAutoAbsenOutcomeMessage } from './internal/auto-absen-outcome';
import {
  createReminderSchedulerInternal,
  formatReminderMessage,
  type CreateReminderSchedulerDeps,
  type ReminderScheduler,
} from './internal/reminder-scheduler';
import {
  createTelegramPollerInternal,
  type CreateTelegramPollerDeps,
  type TelegramPoller,
} from './internal/telegram-poller';

export type { ReminderScheduler, TelegramChannel, TelegramPoller };
export { formatAutoAbsenOutcomeMessage, formatReminderMessage };

export function createTelegramChannel(
  options?: CreateTelegramChannelOptions
): TelegramChannel {
  return createTelegramChannelInternal(options);
}

export function createNotificationsService<
  THKT extends PgQueryResultHKT,
  TSchema extends Record<string, unknown> = Record<string, unknown>,
>(
  db: PgDatabase<THKT, TSchema>,
  deps: CreateNotificationsServiceDeps
): NotificationsService {
  return createNotificationsServiceInternal(db, deps);
}

export function createTelegramPoller(
  deps: CreateTelegramPollerDeps
): TelegramPoller {
  return createTelegramPollerInternal(deps);
}

export function createReminderScheduler(
  deps: CreateReminderSchedulerDeps
): ReminderScheduler {
  return createReminderSchedulerInternal(deps);
}
