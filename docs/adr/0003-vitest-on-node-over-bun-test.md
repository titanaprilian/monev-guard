# 0003: Vitest on Node.js instead of `bun test`

- **Status**: Accepted
- **Date**: 2026-12-09

## Context

While `@repo/backend` executes under the Bun runtime in development and production, frontend tests (`@repo/web`) require React Testing Library with `jsdom`, and the monorepo benefits from a single test runner, mocking API, and configuration surface.

## Decision

All workspaces run tests with Vitest on Node.js through shared presets in `@repo/config-vitest` (`vitest.base.ts`, `vitest.node.ts`, and `vitest.react.ts`).

- All `test` and `test:integration` scripts invoke `vitest run` (for example, `node --env-file=.env.test ./node_modules/.bin/vitest run` in `apps/backend/package.json`).
- Because backend integration tests instantiate Elysia and authentication services under Node.js, `apps/backend/test/setup.ts` installs a minimal `globalThis.Bun` and `Bun.password` test polyfill.
- Bare `bun test` is not supported.

## Consequences

- **Positive**: Backend, frontend, contracts, and database packages share one Vitest configuration, assertion API, and Turborepo task graph.
- **Positive**: React component tests run reliably in `jsdom` with `@testing-library/react`.
- **Negative**: Backend test setup must maintain the `globalThis.Bun` polyfill in `apps/backend/test/setup.ts` whenever backend code uses a new Bun-specific global.
