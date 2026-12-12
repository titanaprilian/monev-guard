import { sql } from 'drizzle-orm';
import {
  check,
  date,
  index,
  pgTable,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';
import { users } from './auth';
import { logRotationEntries } from './log-rotation';

export const clockInLogs = pgTable(
  'clock_in_logs',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    date: date('date').notNull(),
    mode: text('mode').notNull(),
    outcome: text('outcome').notNull(),
    reason: text('reason'),
    logRotationEntryId: text('log_rotation_entry_id').references(
      () => logRotationEntries.id,
      { onDelete: 'set null' }
    ),
    monevAttendanceId: text('monev_attendance_id'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
  },
  (table) => [
    index('clock_in_logs_user_date_created_idx').on(
      table.userId,
      table.date,
      table.createdAt
    ),
    check(
      'clock_in_logs_mode_valid',
      sql`${table.mode} IN ('manual', 'override', 'auto')`
    ),
    check(
      'clock_in_logs_outcome_valid',
      sql`${table.outcome} IN ('succeeded', 'skipped', 'failed')`
    ),
  ]
);

export type ClockInLogRow = typeof clockInLogs.$inferSelect;
export type NewClockInLogRow = typeof clockInLogs.$inferInsert;
