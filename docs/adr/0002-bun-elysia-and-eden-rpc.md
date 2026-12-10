# 0002: Bun, Elysia, and Eden RPC for backend and API types

- **Status**: Accepted
- **Date**: 2026-12-09

## Context

Sharing API request and response shapes between a TypeScript backend and a React frontend often requires manual OpenAPI schemas or generated client SDKs that fall out of sync.

## Decision

The backend (`@repo/backend`) runs on Bun and Elysia, and exposes its inferred `App` type for end-to-end RPC via `@elysiajs/eden`:

1. `apps/backend/src/app.ts` chains all Elysia route plugins in `createApp` and exports `export type App = ReturnType<typeof createApp>`.
2. `apps/backend/src/client.ts` re-exports `type { App }`, and `apps/backend/tsconfig.client.json` emits type declarations (`dist/client.d.ts` and `dist/index.d.ts`) during `bun run build`.
3. `apps/web/src/lib/api.ts` consumes `App` with `edenTreaty<App>` and a custom `fetcher` that handles `credentials: "include"` and silent token refresh.

## Consequences

- **Positive**: Route parameter, body, and response types flow directly from backend TypeBox schemas to frontend call sites with zero code generation step.
- **Positive**: `tsconfig.client.json` emits types without bundling server-only runtime dependencies (`postgres`, `drizzle-orm`) into the browser bundle.
- **Negative**: `@repo/web` typechecks depend on `@repo/backend` building its declaration output (`dependsOn: ["^build"]` in `turbo.json`).
