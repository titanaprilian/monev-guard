# 0001: Deep Modules with lint boundary enforcement

- **Status**: Accepted
- **Date**: 2026-12-09

## Context

AI agents and human contributors working across a growing monorepo lose velocity when feature modules import each other's internal helpers, Zustand stores, or HTTP adapters directly. Written conventions in `AGENTS.md` alone drift unless automated tooling rejects boundary violations.

## Decision

Each application organizes features under `src/modules/<feature>/` using the Deep Modules pattern:

1. `index.ts` is the only public export point for a module.
2. Implementation details, private helpers, and module-local state live under `internal/`.
3. Transport adapters (`http.ts` on the backend, `src/routes/*.tsx` on the frontend) stay outside `index.ts` and wire into thin composition roots (`apps/backend/src/app.ts` and `apps/web/src/router.tsx`).
4. `apps/backend/eslint.config.js` enforces this boundary with the custom `deep-modules/no-cross-module-internal-imports` ESLint rule set to `error`.

## Consequences

- **Positive**: Agents can understand and modify a module by reading its public `index.ts` and `@repo/contracts` without loading unrelated `internal/` files into context.
- **Positive**: `bun run lint` catches cross-module `internal/` imports in CI and local development.
- **Negative**: Cross-cutting helpers must be promoted to `src/lib/` or `@repo/contracts` rather than imported ad hoc from another module.
