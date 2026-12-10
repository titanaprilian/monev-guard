import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  lintMigrationSql,
  lintMigrationsDirectory,
} from '../../src/migration-linter';

describe('migration-linter', () => {
  describe('lintMigrationSql', () => {
    it('passes on safe additive expand-contract migrations', () => {
      const sql = `
        CREATE TABLE "audit_logs" (
          "id" text PRIMARY KEY NOT NULL,
          "created_at" timestamp with time zone NOT NULL
        );
        --> statement-breakpoint
        ALTER TABLE "users" ADD COLUMN "bio" text;
        --> statement-breakpoint
        ALTER TABLE "users" ADD COLUMN "role" text DEFAULT 'member' NOT NULL;
        --> statement-breakpoint
        ALTER TABLE "users" ADD CONSTRAINT "users_failed_attempts_non_negative" CHECK ("users"."failed_attempts" >= 0);
      `;

      expect(lintMigrationSql(sql, '0006_safe.sql')).toEqual([]);
    });

    it('fails on DROP TABLE', () => {
      const sql = `DROP TABLE "users";`;
      const violations = lintMigrationSql(sql, '0006_drop_table.sql');

      expect(violations).toHaveLength(1);
      expect(violations[0]?.rule).toBe('drop-table');
      expect(violations[0]?.file).toBe('0006_drop_table.sql');
      expect(violations[0]?.line).toBe(1);
    });

    it('fails on DROP COLUMN', () => {
      const sql = `ALTER TABLE "users" DROP COLUMN "name";`;
      const violations = lintMigrationSql(sql, '0006_drop_col.sql');

      expect(violations).toHaveLength(1);
      expect(violations[0]?.rule).toBe('drop-column');
    });

    it('fails on DROP CONSTRAINT', () => {
      const sql = `ALTER TABLE "refresh_tokens" DROP CONSTRAINT "refresh_tokens_pkey";`;
      const violations = lintMigrationSql(sql, '0006_drop_constraint.sql');

      expect(violations).toHaveLength(1);
      expect(violations[0]?.rule).toBe('drop-constraint');
    });

    it('fails on ADD COLUMN ... NOT NULL without DEFAULT', () => {
      const sql = `ALTER TABLE "users" ADD COLUMN "tenant_id" text NOT NULL;`;
      const violations = lintMigrationSql(sql, '0006_add_not_null.sql');

      expect(violations).toHaveLength(1);
      expect(violations[0]?.rule).toBe('add-not-null-without-default');
    });

    it('ignores keywords inside SQL comments', () => {
      const sql = `
        -- DROP TABLE "users";
        /* ALTER TABLE "users" DROP COLUMN "name"; */
        ALTER TABLE "users" ADD COLUMN "nickname" text;
      `;

      expect(lintMigrationSql(sql, '0006_comments.sql')).toEqual([]);
    });
  });

  describe('lintMigrationsDirectory', () => {
    it('skips legacy migrations 0000-0005 and lints 0006+ migrations', () => {
      const dir = mkdtempSync(path.join(tmpdir(), 'db-lint-test-'));
      try {
        writeFileSync(
          path.join(dir, '0005_legacy.sql'),
          'ALTER TABLE "refresh_tokens" DROP CONSTRAINT "refresh_tokens_pkey";'
        );
        writeFileSync(
          path.join(dir, '0006_new_unsafe.sql'),
          'ALTER TABLE "users" ADD COLUMN "org_id" text NOT NULL;'
        );

        const result = lintMigrationsDirectory(dir);
        expect(result.filesChecked).toEqual(['0006_new_unsafe.sql']);
        expect(result.violations).toHaveLength(1);
        expect(result.violations[0]?.file).toBe('0006_new_unsafe.sql');
        expect(result.violations[0]?.rule).toBe('add-not-null-without-default');
      } finally {
        rmSync(dir, { recursive: true, force: true });
      }
    });
  });
});
