# Domain Context

This document defines the starter domain terminology for authentication and system configuration. Downstream repositories built from this starter should extend or replace these definitions as their product domain grows.

## Authentication domain

- **User**: A registered account stored in `users` (`packages/db/src/schema/auth.ts`). Identified by a UUID `id`, unique `email`, `name`, and `passwordHash`.
- **Credentials**: An `email` and plaintext `password` pair submitted to `POST /auth/login` or `POST /auth/register`.
- **Access token**: A short-lived HS256 JWT signed by `apps/backend/src/modules/authentication/internal/jwt.ts` with a `sub` claim matching the user `id` and a 15-minute default expiry. Sent in the `Authorization: Bearer <token>` header and held in memory on the web client.
- **Refresh token**: A long-lived opaque token issued on login, registration, and rotation. Stored as a SHA-256 hash (`hashRefreshToken`) in `refresh_tokens` with `expiresAt`, `revoked`, `revokedAt`, and optional `deviceInfo`.
- **Client type**: A transport distinction controlled by the `x-client-type` request header. Default web clients store the refresh token in an `httpOnly` cookie; clients sending `x-client-type: mobile` receive `refreshToken` in the JSON response body.
- **Account lockout**: Brute-force protection tracked on `users` via `failedAttempts` and `lockedUntil`. Exceeding the allowed failed login attempts rejects further login attempts with `AccountLockedError` (HTTP `429`) until `lockedUntil` passes.
- **Session revocation (`sessionsValidAfter`)**: A timestamp on `users` updated by `logoutAll`. Any token or session issued before `sessionsValidAfter` is rejected during verification and refresh.

## System domain

- **System setting**: A key-value configuration record stored in `system` (`packages/db/src/schema/system.ts`) with `id`, unique `key`, `value`, and `createdAt`. Seeded with baseline keys (`environment` and `version`) in `packages/db/src/seed.ts`.
- **Health status**: The service readiness response returned by `GET /health` in `apps/backend/src/modules/health/http.ts`, verifying API responsiveness and database connectivity.
