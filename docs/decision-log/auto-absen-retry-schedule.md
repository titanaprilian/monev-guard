# Auto-absen retry schedule

## Decision

Persist pending retries in a dedicated `auto_absen_retry_state` table. Do not keep retry counts only in scheduler memory. This lets a retry remain due after a backend restart and keeps retry state separate from the user-facing audit log.

Keep `clock_in_logs` as the final audit record. Do not add intermediate log rows for transient failures. A successful attempt writes one success row. A permanent failure writes one failed row immediately. Three transient failures write one final failed row.

A retry-state row is keyed by `(user_id, date)` and stores the number of transient attempts completed and the next attempt time. Store the scheduled time for that date so later retries keep their original schedule if the user edits the guard configuration. The exact SQL types and migration details belong to implementation.

## Retry timing

Run the first attempt at the configured auto-absen time, or at the next scheduler tick if the process starts after that time. Use a retry window of up to 60 minutes. End the window at Jakarta midnight when the scheduled time is less than 60 minutes before midnight.

Place the three attempt slots at the start of the window and at one-third and two-thirds of the window. For an 11:00 PM schedule, the slots are 11:00 PM, 11:20 PM, and 11:40 PM. The scheduler may poll every 60 seconds, but it runs the clock-in action only when the stored `next_attempt_at` is due. Do not run retries after Jakarta midnight or bunch missed slots into immediate back-to-back calls.

## Flow

```mermaid
flowchart TD
    A[Scheduler wakes every 60 seconds] --> B[Acquire scheduler lock]
    B --> C[Read current Jakarta date and time]
    C --> D[Prune retry rows from previous dates]
    D --> E[Find enabled users whose clock-in time has arrived]
    E --> F{Retry row exists for user and date?}

    F -- No --> G[Run first clock-in attempt]
    F -- Yes --> H{Is next_attempt_at due?}
    H -- No --> I[Skip user this tick]
    H -- Yes --> J[Run next clock-in attempt]

    G --> K{Clock-in result?}
    J --> K

    K -- Success --> L[Write success audit row]
    K -- Permanent failure --> M[Write failed audit row]
    L --> N[Delete retry row if present]
    M --> N

    K -- Transient failure --> O{Was this attempt number 3?}
    O -- No --> P[Save attempt count and next_attempt_at]
    P --> Q[Wait for a later scheduler tick]
    O -- Yes --> R[Write one final failed audit row]
    R --> S[Delete retry row]
```

## Example: 11:00 PM schedule

```text
11:00 PM  Attempt 1
          Transient failure: save attempt 1, next attempt at 11:20 PM

11:20 PM  Attempt 2
          Transient failure: save attempt 2, next attempt at 11:40 PM

11:40 PM  Attempt 3
          Transient failure: write one final failed log and delete retry state
```

A success or permanent failure at any attempt writes its final audit row and clears retry state. A transient failure on the first or second attempt writes no audit row.
