# Agent Context Protocol (Database Package)

This document defines the rules of engagement for agents working in `packages/db` (`@repo/db`). Read it in addition to the root [AGENTS.md](../../AGENTS.md). When rules conflict, this document takes precedence within `packages/db`.

## Schema ownership

- **Single source of truth**: All PostgreSQL table definitions, foreign keys, and inferred row types (`$inferSelect`, `$inferInsert`) live in `packages/db/src/schema/`.
- **Public barrel**: `packages/db/src/index.ts` is the only public export point for `@repo/db`. It exports schemas, `createDbClient`, `DEFAULT_DATABASE_URL`, `MIGRATIONS_FOLDER`, and `seed`.
- **No app-local schemas**: Applications such as `@repo/backend` must import tables and `DbClient` from `@repo/db` instead of defining duplicate Drizzle tables or raw SQL DDL inside `apps/`.

## Expand-contract migration conventions

Treat `packages/db/drizzle/` as an append-only ledger of SQL migrations:

1. **Never edit applied migrations**: Once a migration file and its `drizzle/meta/` snapshot exist in `main`, do not modify or delete them. Generate a new migration instead.
2. **Expand first**: Add new nullable columns, new tables, or new indexes in an additive migration before deploying application code that writes to them.
3. **Migrate and backfill**: Backfill existing rows or dual-write from application code, then add `NOT NULL` or strict constraints in a follow-up migration once all rows are valid.
4. **Contract last**: Drop legacy columns or tables only after no running application code reads or writes them.

## Commands and workflow

Run all database commands from the repository root or within `packages/db`:

- `bun run db:generate`: Generate SQL migrations from changes in `src/schema/`. Commit both the generated `.sql` file and `drizzle/meta/` updates.
- `bun run db:migrate`: Apply pending migrations in `drizzle/` to the target `DATABASE_URL`.
- `bun run db:push`: Push schema directly during local prototyping only. Do not use `db:push` as a substitute for committed migrations.
- `bun run db:seed`: Run `src/run-seeder.ts` to reset and populate deterministic starter rows (`users` and `system`).

## Testing

- Schema unit tests live in `packages/db/test/unit/` and run via `turbo run test --filter=@repo/db`.
- Integration tests in `apps/backend/test/global-setup.ts` apply `MIGRATIONS_FOLDER` automatically against `test_db` before executing backend HTTP tests.
