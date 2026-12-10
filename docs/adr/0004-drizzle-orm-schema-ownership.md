# 0004: Drizzle ORM schema ownership in `@repo/db`

- **Status**: Accepted
- **Date**: 2026-12-09

## Context

Allowing application packages to define their own database tables or manage separate migration folders leads to schema drift, conflicting SQL migrations, and duplicated connection pools.

## Decision

`packages/db` (`@repo/db`) is the sole owner of PostgreSQL schemas, client instantiation, migrations, and seeders:

1. All Drizzle `pgTable` definitions and inferred row types live in `packages/db/src/schema/`.
2. Generated SQL migrations and snapshots live exclusively in `packages/db/drizzle/` and are managed via `bun run db:generate` and `bun run db:migrate`.
3. `packages/db/src/client.ts` exports `createDbClient`, `DEFAULT_DATABASE_URL`, and `MIGRATIONS_FOLDER` so both `apps/backend` and integration test setup (`apps/backend/test/global-setup.ts`) share one client and migration source.

## Consequences

- **Positive**: Schema changes have one reviewable history in `packages/db/drizzle/` and one set of inferred TypeScript types across the monorepo.
- **Positive**: Integration tests run the exact same Drizzle migrations used in local development and production.
- **Negative**: Application features that need new tables or columns must start with a schema and migration change in `packages/db`.
