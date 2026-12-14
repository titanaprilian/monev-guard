# Auto-absen scheduler

## Decision

Run auto-absen inside the backend process as an in-process polling loop instead of adding an external cron service or job queue. Wire `start()` and `stop()` into the server lifecycle in `apps/backend/src/index.ts` alongside `SIGINT` and `SIGTERM` shutdown handling, keeping `createApp` process-agnostic.

Place the scheduler in a dedicated `auto-absen-scheduler` module with no HTTP routes. Query the public `guard_configs`, `clock_in_logs`, and `auto_absen_retry_state` tables directly and delegate execution to `AutoClockInRunner.run(userId)`. This avoids expanding the public APIs of `GuardService` and `ClockInService` with scheduler-only queries while respecting Deep Module boundaries.

Prevent overlapping ticks at two layers:

1. **In-process coalescing**: `tick()` stores the active run in `activeTick` and returns that promise if another tick starts before the current batch finishes.
2. **Cross-instance Postgres advisory lock**: `runLockedTick()` reserves a dedicated `postgres.js` connection (`db.$client.reserve()`) and calls `pg_try_advisory_lock`. If another instance holds the lock, the tick exits immediately. Using a session-level lock on a reserved connection avoids holding a database transaction open across upstream HTTP calls to MagangHub and SiapKerja.

Evaluate all schedules in `Asia/Jakarta` (WIB, UTC+7, no DST). Compare `guard_configs.clock_in_time <= localTime.time` using zero-padded 24-hour `HH:MM` strings (constrained in the database to `17:00` through `23:00` WIB). Using `<=` instead of `=` ensures a restart or slow tick still catches up users whose exact minute passed.

## Tick lifecycle

1. `start()` runs one immediate `tick()` for startup catch-up, then schedules a `tick()` every 60 seconds.
2. `stop()` clears the timer and awaits `activeTick` so any in-flight tick unlocks `pg_advisory_unlock` and releases its reserved session before `db.$client.end()`.
3. Each locked tick converts `now` to `Asia/Jakarta` date and time, then prunes `auto_absen_retry_state` rows from prior Jakarta dates or for users who already have a `mode = 'auto'` row in `clock_in_logs` today.
4. **Pass 1 (due retries)**: Select rows from `auto_absen_retry_state` joined with `guard_configs` where `date = today`, `next_attempt_at <= now`, `auto_absen = true`, and no `mode = 'auto'` log exists today. Process them sequentially ordered by `userId` and record their IDs in `retryUserIds`.
5. **Pass 2 (new due candidates)**: Select rows from `guard_configs` where `auto_absen = true`, `clock_in_time <= localTime.time`, no `mode = 'auto'` log exists today, and no `auto_absen_retry_state` row exists today. Skip any `userId` in `retryUserIds`, then process the rest sequentially ordered by `userId`.
6. Wrap each user call in error handling so an exception for one user does not abort later users in the same tick. Unexpected errors thrown by the runner are treated as retryable `submission_failed` outcomes.

For retry slot calculation, `auto_absen_retry_state` persistence, and the ownership split for `clock_in_logs`, see [auto-absen-retry-schedule.md](./auto-absen-retry-schedule.md).

## Flow

```mermaid
flowchart TD
    A[start or 60s timer] --> B{activeTick running?}
    B -- Yes --> C[Return activeTick promise]
    B -- No --> D[Reserve PG session]

    D --> E{pg_try_advisory_lock?}
    E -- No --> F[Release session and exit]
    E -- Yes --> G[Read Asia/Jakarta date and HH:MM]

    G --> H[Prune prior-date and logged retry rows]
    H --> I[Pass 1: run due retries]
    I --> J[Pass 2: run new due configs]

    J --> K[Skip users in retryUserIds]
    K --> L[Call runner sequentially per user]
    L --> M[Unlock advisory lock and release session]
```

## Tradeoffs and edge cases

- **Midnight-crossing double-run guard**: If a retry runs right before midnight (`23:59` WIB) and the runner records a `clock_in_logs` row dated for the next Jakarta day, deleting the old retry row leaves no log and no retry row for the tick's date. Tracking `retryUserIds` prevents Pass 2 from re-running that user in the same tick.
- **Suppression checks only `mode = 'auto'`**: A `manual` or `override` row in `clock_in_logs` does not suppress the scheduler. The scheduler still invokes the runner so the runner can decide whether to record an auto `skipped` entry.
- **Sequential execution under one global lock**: Running users one by one in `asc(userId)` order keeps locking simple and avoids bursting upstream services. If active user count grows and upstream calls are slow, a tick can run past 60 seconds; `activeTick` and the advisory lock keep that safe, but later users wait longer.
- **Single timezone assumption**: Hardcoding `Asia/Jakarta` fits the WIB attendance window (`17:00` to `23:00`). Supporting WITA or WIT later would require storing a timezone per user and evaluating eligibility per timezone.
