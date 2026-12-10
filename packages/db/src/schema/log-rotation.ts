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

export const logRotationEntries = pgTable(
  'log_rotation_entries',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    activityLog: text('activity_log').notNull(),
    lessonLearned: text('lesson_learned').notNull(),
    obstacles: text('obstacles').notNull(),
    position: integer('position').notNull(),
    used: boolean('used').notNull().default(false),
    usedAt: timestamp('used_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull(),
  },
  (table) => [
    index('log_rotation_entries_user_position_idx').on(
      table.userId,
      table.position
    ),
    check(
      'log_rotation_entries_used_at_matches_used',
      sql`(${table.used} = true) OR (${table.usedAt} IS NULL)`
    ),
  ]
);

export type LogRotationEntryRow = typeof logRotationEntries.$inferSelect;
export type NewLogRotationEntryRow = typeof logRotationEntries.$inferInsert;
