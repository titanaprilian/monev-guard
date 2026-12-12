import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  doublePrecision,
  pgTable,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';
import { users } from './auth';

export const guardConfigs = pgTable(
  'guard_configs',
  {
    userId: text('user_id')
      .primaryKey()
      .references(() => users.id, {
        onDelete: 'cascade',
        onUpdate: 'no action',
      }),
    autoAbsen: boolean('auto_absen').notNull().default(false),
    clockInTime: text('clock_in_time').notNull().default('17:00'),
    offDays: text('off_days')
      .array()
      .notNull()
      .default(sql`ARRAY['saturday', 'sunday']::text[]`),
    skipNationalHolidays: boolean('skip_national_holidays')
      .notNull()
      .default(true),
    location: text('location'),
    latitude: doublePrecision('latitude'),
    longitude: doublePrecision('longitude'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull(),
  },
  (table) => [
    check(
      'guard_configs_clock_in_time_format',
      sql`${table.clockInTime} ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'`
    ),
    check(
      'guard_configs_clock_in_time_window',
      sql`${table.clockInTime}::time BETWEEN '17:00'::time AND '23:00'::time`
    ),
    check(
      'guard_configs_off_days_valid',
      sql`${table.offDays} <@ ARRAY['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday']::text[]`
    ),
    check(
      'guard_configs_latitude_range',
      sql`${table.latitude} IS NULL OR (${table.latitude} >= -90 AND ${table.latitude} <= 90)`
    ),
    check(
      'guard_configs_longitude_range',
      sql`${table.longitude} IS NULL OR (${table.longitude} >= -180 AND ${table.longitude} <= 180)`
    ),
    check(
      'guard_configs_coordinates_paired',
      sql`(${table.latitude} IS NULL) = (${table.longitude} IS NULL)`
    ),
  ]
);

export type GuardConfigRow = typeof guardConfigs.$inferSelect;
export type NewGuardConfigRow = typeof guardConfigs.$inferInsert;
