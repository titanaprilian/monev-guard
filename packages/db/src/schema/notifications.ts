import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  index,
  integer,
  pgTable,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';
import { users } from './auth';

export const notificationConfigs = pgTable(
  'notification_configs',
  {
    userId: text('user_id')
      .primaryKey()
      .references(() => users.id, {
        onDelete: 'cascade',
        onUpdate: 'no action',
      }),
    telegramChatId: text('telegram_chat_id'),
    remindBeforeGuard: boolean('remind_before_guard').notNull().default(true),
    notifyAutoAbsenOutcome: boolean('notify_auto_absen_outcome')
      .notNull()
      .default(true),
    leadMinutes: integer('lead_minutes').notNull().default(180),
    intervalMinutes: integer('interval_minutes').notNull().default(30),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull(),
  },
  (table) => [
    check(
      'notification_configs_lead_minutes_range',
      sql`${table.leadMinutes} >= 15 AND ${table.leadMinutes} <= 360`
    ),
    check(
      'notification_configs_interval_minutes_range',
      sql`${table.intervalMinutes} >= 5 AND ${table.intervalMinutes} <= 180`
    ),
  ]
);

export const telegramLinkTokens = pgTable(
  'telegram_link_tokens',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, {
        onDelete: 'cascade',
        onUpdate: 'no action',
      }),
    tokenHash: text('token_hash').notNull().unique(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    usedAt: timestamp('used_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
  },
  (table) => [index('telegram_link_tokens_user_id_idx').on(table.userId)]
);

export type NotificationConfigRow = typeof notificationConfigs.$inferSelect;
export type NewNotificationConfigRow = typeof notificationConfigs.$inferInsert;
export type TelegramLinkTokenRow = typeof telegramLinkTokens.$inferSelect;
export type NewTelegramLinkTokenRow = typeof telegramLinkTokens.$inferInsert;
