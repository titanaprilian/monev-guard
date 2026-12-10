# Architecture

This document describes the monorepo structure, module boundaries, end-to-end type flow, authentication lifecycle, and database migration workflow.

## Monorepo codemap

```text
.
├── apps/
│   ├── backend/          # @repo/backend — Elysia HTTP server and domain modules
│   └── web/              # @repo/web — Vite, React, and TanStack Router frontend
├── packages/
│   ├── config-vitest/    # @repo/config-vitest — Shared Vitest Node and React presets
│   ├── contracts/        # @repo/contracts — Shared domain types, interfaces, and errors
│   └── db/               # @repo/db — Drizzle ORM schema, client, migrations, and seeders
├── docs/
│   └── adr/              # Architecture Decision Records
├── AGENTS.md             # Root Agent Context Protocol
├── ARCHITECTURE.md       # System architecture reference
└── CONTEXT.md            # Starter domain terminology
```

## Workspace responsibilities

- `@repo/backend` (`apps/backend`): Hosts domain services (`src/modules/<feature>/`), Elysia HTTP adapters (`http.ts`), the `createApp` composition root (`src/app.ts`), and the Bun process entrypoint (`src/index.ts`).
- `@repo/web` (`apps/web`): Hosts React feature modules (`src/modules/<feature>/`), TanStack Router route composition roots (`src/routes/`), shared UI primitives (`src/components/ui/`), and the Eden RPC client (`src/lib/api.ts`).
- `@repo/contracts` (`packages/contracts`): Defines shared TypeScript domain types, service interfaces (such as `AuthenticationService`), and domain error classes consumed by both `@repo/backend` and `@repo/web`.
- `@repo/db` (`packages/db`): Owns PostgreSQL table definitions in `src/schema/`, the `createDbClient` factory, SQL migrations in `drizzle/`, and the deterministic `seed` function.
- `@repo/config-vitest` (`packages/config-vitest`): Provides `vitest.base.ts`, `vitest.node.ts`, and `vitest.react.ts` presets so all workspaces share one test runner configuration.

## Deep Modules boundaries

Each feature module under `src/modules/<feature>/` exposes a single public barrel at `index.ts` and hides implementation details inside `internal/`.

- **Backend**: `src/modules/<feature>/index.ts` exports protocol-agnostic factory functions (such as `createAuthenticationService`). HTTP adapters live in `src/modules/<feature>/http.ts` and are never re-exported from `index.ts`. Only `src/app.ts` imports `http.ts` files to chain them onto the Elysia instance.
- **Frontend**: `src/modules/<feature>/index.ts` exports public React components and hooks. Module-specific Zustand stores, schemas, and subcomponents stay inside `internal/`. Route files under `src/routes/` compose public module exports without containing business logic.
- **Lint enforcement**: `apps/backend/eslint.config.js` registers the `deep-modules/no-cross-module-internal-imports` rule as an error. Any import targeting another module's `internal/` directory fails linting.

## Eden RPC end-to-end type flow

End-to-end API type safety flows from Elysia route definitions to the React client without code generation:

1. `apps/backend/src/modules/<feature>/http.ts` defines Elysia routes with TypeBox (`t.Object(...)`) request validation and `successResponse` or `errorResponse` return shapes.
2. `apps/backend/src/app.ts` chains all feature plugins inside `createApp` and exports `export type App = ReturnType<typeof createApp>`.
3. `apps/backend/src/client.ts` re-exports `type { App } from "./app"`. The `@repo/backend` build script runs `tsc -p tsconfig.client.json` to emit declaration files (`dist/client.d.ts` and `dist/index.d.ts`) without bundling server runtime code into `@repo/web`.
4. `apps/web/src/lib/api.ts` imports `type { App } from '@repo/backend'` and creates `edenTreaty<App>(API_URL, { fetcher: customFetcher })`.

When backend route schemas or response shapes change, run `bun run build` or `bun run typecheck` to verify `@repo/web` against the updated `App` type.

## Auth and JWT lifecycle

Authentication spans `@repo/contracts`, `@repo/db`, `@repo/backend`, and `@repo/web`:

1. **Registration and login**: `POST /auth/register` and `POST /auth/login` validate credentials via `AuthenticationService`, hash or verify passwords with `Bun.password`, and enforce account lockout after repeated failed attempts (`failedAttempts` and `lockedUntil` on `users`).
2. **Token issuance**: The backend signs a short-lived HS256 JWT access token (`signJwt` in `apps/backend/src/modules/authentication/internal/jwt.ts`, 15-minute default expiry) and stores a SHA-256 hash (`hashRefreshToken`) of the refresh token in `refresh_tokens`.
3. **Client delivery**: Web clients receive the refresh token in an `httpOnly`, `secure`, `sameSite: "lax"` cookie and receive only `accessToken` in the JSON payload. Mobile clients pass `x-client-type: mobile` to receive both `accessToken` and `refreshToken` in the JSON payload.
4. **Authenticated requests and silent refresh**: `apps/web/src/lib/api.ts` stores the access token in memory. When no access token is present or a request returns `401`, `customFetcher` deduplicates a `POST /auth/refresh` call with `credentials: "include"` and retries the request with the new `Authorization: Bearer <token>` header.
5. **Logout and session revocation**: `POST /auth/logout` revokes a single refresh token and clears the cookie. `POST /auth/logout-all` sets `sessionsValidAfter` on the `users` row and revokes active tokens so all existing sessions for that user are invalidated.

## Database migration workflow

Schema changes flow exclusively through `@repo/db`:

1. Edit or add table definitions in `packages/db/src/schema/`.
2. Run `bun run db:generate` from the repository root to generate a new SQL migration and snapshot in `packages/db/drizzle/`.
3. Review the generated SQL file and ensure changes follow expand-contract conventions documented in [packages/db/AGENTS.md](./packages/db/AGENTS.md).
4. Run `bun run db:migrate` to apply pending migrations to your local PostgreSQL database. Integration tests run `migrate` automatically against `test_db` in `apps/backend/test/global-setup.ts`.
