import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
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

    it('allows replacing a CHECK constraint with a drop immediately followed by an add of the same name', () => {
      const sql = `
        ALTER TABLE "clock_in_logs" DROP CONSTRAINT "clock_in_logs_mode_valid";--> statement-breakpoint
        ALTER TABLE "clock_in_logs" ADD CONSTRAINT "clock_in_logs_mode_valid" CHECK ("clock_in_logs"."mode" IN ('manual', 'override', 'auto'));--> statement-breakpoint
      `;

      expect(lintMigrationSql(sql, '0013_auto_mode.sql')).toEqual([]);
    });

    it('allows a quoted, schema-qualified replacement with different identifier casing', () => {
      const sql = `
        ALTER TABLE "public"."Clock_In_Logs" DROP CONSTRAINT "Mode_Valid";--> statement-breakpoint
        ALTER TABLE PUBLIC.clock_in_logs ADD CONSTRAINT "mode_valid" CHECK ("mode" IN ('auto'));
      `;

      expect(lintMigrationSql(sql, '0013_auto_mode.sql')).toEqual([]);
    });

    it('still fails on an unpaired DROP CONSTRAINT', () => {
      const sql = `
        ALTER TABLE "clock_in_logs" DROP CONSTRAINT "clock_in_logs_mode_valid";--> statement-breakpoint
        ALTER TABLE "clock_in_logs" ADD COLUMN "note" text;
      `;
      const violations = lintMigrationSql(sql, '0013_unpaired.sql');

      expect(violations).toHaveLength(1);
      expect(violations[0]?.rule).toBe('drop-constraint');
    });

    it('still fails when the following ADD CONSTRAINT uses a different name', () => {
      const sql = `
        ALTER TABLE "clock_in_logs" DROP CONSTRAINT "clock_in_logs_mode_valid";--> statement-breakpoint
        ALTER TABLE "clock_in_logs" ADD CONSTRAINT "clock_in_logs_mode_valid_v2" CHECK ("mode" IN ('auto'));
      `;
      const violations = lintMigrationSql(sql, '0013_renamed.sql');

      expect(violations).toHaveLength(1);
      expect(violations[0]?.rule).toBe('drop-constraint');
    });

    it('still fails when the following ADD CONSTRAINT is not a CHECK', () => {
      const sql = `
        ALTER TABLE "clock_in_logs" DROP CONSTRAINT "clock_in_logs_mode_valid";--> statement-breakpoint
        ALTER TABLE "clock_in_logs" ADD CONSTRAINT "clock_in_logs_mode_valid" UNIQUE ("mode");
      `;
      const violations = lintMigrationSql(sql, '0013_not_check.sql');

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

    it('rejects a same-named CHECK replacement of a foreign key from the previous snapshot', () => {
      const dir = mkdtempSync(path.join(tmpdir(), 'db-lint-test-'));
      try {
        mkdirSync(path.join(dir, 'meta'));
        writeFileSync(
          path.join(dir, 'meta', '0006_snapshot.json'),
          JSON.stringify({
            tables: {
              'public.clock_in_logs': {
                name: 'clock_in_logs',
                foreignKeys: { clock_in_logs_mode_valid: {} },
                uniqueConstraints: {},
                primaryKeys: {},
              },
            },
          })
        );
        writeFileSync(
          path.join(dir, '0007_key_swap.sql'),
          'ALTER TABLE "clock_in_logs" DROP CONSTRAINT "clock_in_logs_mode_valid";ALTER TABLE "clock_in_logs" ADD CONSTRAINT "clock_in_logs_mode_valid" CHECK ("mode" IN (\'auto\'));'
        );

        const result = lintMigrationsDirectory(dir);
        expect(result.violations).toHaveLength(1);
        expect(result.violations[0]?.rule).toBe('drop-constraint');
      } finally {
        rmSync(dir, { recursive: true, force: true });
      }
    });

    it('allows replacing a CHECK constraint listed in the previous snapshot', () => {
      const dir = mkdtempSync(path.join(tmpdir(), 'db-lint-test-'));
      try {
        mkdirSync(path.join(dir, 'meta'));
        writeFileSync(
          path.join(dir, 'meta', '0006_snapshot.json'),
          JSON.stringify({
            tables: {
              'public.clock_in_logs': {
                name: 'clock_in_logs',
                foreignKeys: {},
                uniqueConstraints: {},
                primaryKeys: {},
                checkConstraints: { clock_in_logs_mode_valid: {} },
              },
            },
          })
        );
        writeFileSync(
          path.join(dir, '0007_wide_check.sql'),
          'ALTER TABLE "clock_in_logs" DROP CONSTRAINT "clock_in_logs_mode_valid";ALTER TABLE "clock_in_logs" ADD CONSTRAINT "clock_in_logs_mode_valid" CHECK ("mode" IN (\'manual\', \'auto\'));'
        );

        expect(lintMigrationsDirectory(dir).violations).toEqual([]);
      } finally {
        rmSync(dir, { recursive: true, force: true });
      }
    });
  });
});
