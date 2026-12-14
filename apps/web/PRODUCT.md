# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Primary users:** Indonesian MagangHub (Kemnaker) interns in a personal or small-circle group whose accounts are provisioned and managed by an administrator.
- **Secondary users (Admin):** The operator managing user accounts (`/users`) for the small circle.
- **Situation & job:** Interns must submit daily attendance and three-part logbook entries (`activityLog`, `lessonLearned`, `obstacles`) to MagangHub Monev within the `17:00–23:00` WIB (`Asia/Jakarta`) window. They use MonevGuard to automate those daily submissions reliably and check in quickly from desktop or mobile web when needed.

## Product Purpose

MonevGuard automates and monitors daily MagangHub Monev attendance ("Auto-Absen") and logbook submissions via Kemnaker / SiapKerja SSO so interns do not miss mandatory daily check-ins.

Success means set-and-forget reliability: zero missed clock-ins, immediate visibility into queue runway and submission failures, and fast recovery when an upstream call, credential, or queue runs dry.

## Positioning

A focused, self-hosted reliability guard tailored specifically to MagangHub Monev's 5-step Kemnaker SSO flow, `17:00–23:00` WIB attendance window, and 3-field (`>= 100` character each) daily logbook format — combining scheduled Auto-Absen with retries, a pre-authored FIFO logbook rotation queue, and manual/override recovery in one place.

## Operating Context

- **Daily window & timezone:** All Auto-Absen schedules and retry windows evaluate in `Asia/Jakarta` (WIB, UTC+7) between `17:00` and `23:00`.
- **Core workflows:**
  1. Connect SiapKerja / Kemnaker credentials in Profile (`/profile`).
  2. Stock and order the personal logbook queue in Log Rotation (`/log-rotations`) manually or via JSON import; Auto-Absen consumes `#1 Next` and moves it to `Used`.
  3. Configure Auto-Absen schedule, monitor retries, or trigger manual/override clock-ins in Guard (`/guard`).
  4. Review attendance status at a glance on Dashboard (`/`).
- **Devices:** Used across both desktop and mobile web browsers.

## Capabilities and Constraints

- **Implemented routes & modules:** Dashboard (`/`), Guard (`/guard`), Log Rotation (`/log-rotations`), Profile (`/profile`), Login (`/login`), and admin-only Users (`/users`).
- **Role-based access:** `user` role for intern workflows; `admin` role for user management. No public self-serve distribution assumed.
- **Upstream dependency:** Integrates with `monev-api.maganghub.kemnaker.go.id` and `account.kemnaker.go.id` (Kemnaker SSO). Upstream timeouts, CSRF/session expiry, and retry states are routine operational realities.
- **Logbook field constraint:** Each logbook entry requires three text fields (`activityLog`, `lessonLearned`, `obstacles`), each at least 100 characters (`MIN_LOG_ROTATION_FIELD_LENGTH`).
- **Language convention:** English UI copy throughout, preserving Indonesian domain terms where natural (`Auto-Absen`, `MagangHub`, `SiapKerja`, `WIB`).

## Brand Commitments

- **Product name:** `MonevGuard`.
- **Voice & terminology:** Direct, operational English UI copy with familiar Indonesian domain terms (`Auto-Absen`, `MagangHub`, `SiapKerja`, `WIB`).

## Evidence on Hand

- Live application codebase (`apps/web`, `apps/backend`, `packages/contracts`, `packages/db`) and architecture/domain docs (`docs/maganghub-api.md`, `docs/decision-log/auto-absen-scheduler.md`, `docs/decision-log/auto-absen-retry-schedule.md`).
- No public marketing testimonials, external customer logos, or public benchmarks exist; future work must not fabricate them.

## Product Principles

1. **Zero-surprise reliability:** Surface runway status, next scheduled entry, and submission or retry failures clearly so users know at a glance whether tonight's clock-in is safe.
2. **Fast recovery over ceremony:** When a submission fails, credentials expire, or the queue runs low, put the corrective action (retry, override, reset used entry, add/import entries) immediately within reach.
3. **Respect real data density:** Logbook entries are multi-hundred-character records; layouts must keep lists scannable without crushing text or hiding critical state.
4. **Honest operational language:** Use clear status labels, real timestamps (`Asia/Jakarta`), and exact domain terms (`Auto-Absen`, `MagangHub`, `SiapKerja`, `WIB`) instead of vague filler.
