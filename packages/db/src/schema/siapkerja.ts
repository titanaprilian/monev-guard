import { sql } from 'drizzle-orm';
import { check, pgTable, text, timestamp } from 'drizzle-orm/pg-core';
import { users } from './auth';

export const siapkerjaAccounts = pgTable(
  'siapkerja_accounts',
  {
    userId: text('user_id')
      .primaryKey()
      .references(() => users.id, {
        onDelete: 'cascade',
        onUpdate: 'no action',
      }),
    siapkerjaUsername: text('siapkerja_username').notNull(),
    encryptedPassword: text('encrypted_password').notNull(),
    encryptedAccessToken: text('encrypted_access_token'),
    accessTokenExpiresAt: timestamp('access_token_expires_at', {
      withTimezone: true,
    }),
    lastVerifiedAt: timestamp('last_verified_at', {
      withTimezone: true,
    }).notNull(),
    fullname: text('fullname').notNull(),
    mitra: text('mitra'),
    position: text('position'),
    participantId: text('participant_id'),
    startDate: text('start_date'),
    endDate: text('end_date'),
    companyAddress: text('company_address'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull(),
  },
  (table) => [
    check(
      'siapkerja_accounts_username_not_blank',
      sql`length(btrim(${table.siapkerjaUsername})) > 0`
    ),
    check(
      'siapkerja_accounts_encrypted_password_not_blank',
      sql`length(btrim(${table.encryptedPassword})) > 0`
    ),
  ]
);

export type SiapkerjaAccountRow = typeof siapkerjaAccounts.$inferSelect;
export type NewSiapkerjaAccountRow = typeof siapkerjaAccounts.$inferInsert;
