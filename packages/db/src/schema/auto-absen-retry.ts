import { sql } from 'drizzle-orm';
import {
  check,
  date,
  index,
  integer,
  pgTable,
  primaryKey,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';
import { users } from './auth';

export const autoAbsenRetryStates = pgTable(
  'auto_absen_retry_state',
  {
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    date: date('date').notNull(),
    attemptsCompleted: integer('attempts_completed').notNull(),
    scheduledAt: timestamp('scheduled_at', { withTimezone: true }).notNull(),
    nextAttemptAt: timestamp('next_attempt_at', {
      withTimezone: true,
    }).notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.userId, table.date] }),
    index('auto_absen_retry_state_date_due_idx').on(
      table.date,
      table.nextAttemptAt
    ),
    check(
      'auto_absen_retry_state_attempts_valid',
      sql`${table.attemptsCompleted} > 0 AND ${table.attemptsCompleted} < 3`
    ),
  ]
);

export type AutoAbsenRetryState = typeof autoAbsenRetryStates.$inferSelect;
export type NewAutoAbsenRetryState = typeof autoAbsenRetryStates.$inferInsert;
