# 0005: Advisory Dependency Audit in CI

- **Status**: Accepted
- **Date**: 2026-12-10

## Context

The `security` job in `.github/workflows/ci.yml` runs `bun audit` with `continue-on-error: true`. We need an explicit policy on whether dependency audit findings should fail CI and how existing high or critical findings are handled.

In this monorepo, `bun audit --prod` (Bun v1.4.5) still reports transitive `devDependencies` pulled through workspace packages (such as `eslint`, `vite`, `vitest`, and `jsdom`), and `bun audit fix` does not resolve workspace lockfiles cleanly. Making `bun audit` hard-fail CI would block unrelated feature PRs whenever an upstream advisory is published against a dev-only or unused transitive dependency.

## Decision

Keep the `security` job in `.github/workflows/ci.yml` non-blocking (`continue-on-error: true`), scoped to `--audit-level=high`, with known non-actionable advisories explicitly allow-listed via `--ignore`.

### Triage Process

1. **Fixable in-range**: Upgrade affected direct or semver-compatible dependencies (`bun update`) and verify all checks pass. As part of adopting this policy, `zod`, `@tanstack/react-router`, `@tanstack/router-vite-plugin`, `jsdom`, and `postcss` were updated, resolving the `zod`, `seroval`, `undici`, and `nanoid` high advisories.
2. **Unfixable or non-applicable**: When a high/critical advisory affects only dev/build/test tooling, a non-used platform (for example Windows-only command spawning), or an unused optional sub-dependency, add `--ignore=<GHSA>` in `.github/workflows/ci.yml` and record the rationale in the allow-list table below.
3. **Periodic review**: Review `bun audit` output on dependency-bump PRs (including Dependabot PRs) and remove stale `--ignore` flags once upstream packages ship patched versions.

### Allow-Listed High/Critical Advisories

| Package           | Severity       | Advisories                                                          | Rationale                                                                            |
| ----------------- | -------------- | ------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| `brace-expansion` | High           | `GHSA-qhr7-859c-m2p7`, `GHSA-6j4f-fj2g-mc7p`                        | Transitive via `eslint` and `typescript-eslint`; dev-only linting tool               |
| `cross-spawn`     | Critical, High | `GHSA-ghv9-86vm-4v8m`, `GHSA-m6qr-m48x-3xhh`, `GHSA-w3gc-668g-rf8f` | Transitive via `eslint`; Windows batch/shell execution only                          |
| `js-yaml`         | High           | `GHSA-2883-xcg3-v3hh`                                               | Transitive via `eslint` (`@eslint/eslintrc`); dev-only linting tool                  |
| `source-map-js`   | High           | `GHSA-68fv-2mgg-jv7q`                                               | Transitive via `jsdom` and `@vitest/coverage-v8`; test-only tooling                  |
| `vite`            | High           | `GHSA-587h-7wmj-h5pm`                                               | `launch-editor` Windows path check bypass; dev server only, fixed in Vite 8          |
| `ws`              | High           | `GHSA-37g9-w4hg-h9qr`                                               | Transitive via `drizzle-orm` -> `@libsql/client`; unused (this repo uses `postgres`) |

## Consequences

- **Positive**: Unrelated PRs are not blocked by upstream dev-only or unused transitive advisories.
- **Positive**: New high/critical advisories stand out immediately in the Security Audit step output because known allow-listed advisories are suppressed.
- **Negative**: Requires discipline to review Security Audit warnings on dependency PRs and prune stale `--ignore` flags when upstream packages upgrade.
