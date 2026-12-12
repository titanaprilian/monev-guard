import type { LogRotationEntry } from './log-rotation';
import type { MagangHubHoliday } from './maganghub';

export type ClockInMode = 'manual' | 'override' | 'auto';
export type ClockInOutcome = 'succeeded' | 'skipped' | 'failed';

export const CLOCK_IN_REASONS = [
  'off_day',
  'national_holiday',
  'already_clocked_in',
  'queue_empty',
  'location_missing',
  'monev_not_configured',
  'siapkerja_not_connected',
  'siapkerja_auth_failed',
  'monev_unavailable',
  'submission_failed',
] as const;
export type ClockInReason = (typeof CLOCK_IN_REASONS)[number];

export type ClockInLogEntry = {
  id: string;
  userId: string;
  date: string;
  mode: ClockInMode;
  outcome: ClockInOutcome;
  reason: string | null;
  logRotationEntryId: string | null;
  monevAttendanceId: string | null;
  createdAt: Date;
};

export type ClockInGuardEvaluation =
  | { status: 'allowed' }
  | {
      status: 'blocked';
      reason: 'off_day' | 'national_holiday';
      holiday: MagangHubHoliday | null;
    };

export type ClockInDryRunState =
  | 'ready'
  | 'guarded'
  | 'already_clocked_in'
  | 'unconfigured'
  | 'location_missing'
  | 'queue_empty';

export type ClockInDryRunResult = {
  date: string;
  state: ClockInDryRunState;
  guard: ClockInGuardEvaluation;
  location: {
    name: string | null;
    latitude: number | null;
    longitude: number | null;
    fromProfile: boolean;
  };
  attendanceId: string | null;
  queuedEntries: LogRotationEntry[];
  selectedEntryId: string | null;
  holidayWarning: string | null;
};

export type ClockInExecutionInput = {
  force?: boolean;
  logRotationEntryId?: string;
};

export type ClockInExecutionResult = {
  outcome: ClockInOutcome;
  log: ClockInLogEntry;
};

export type AutoClockInResult =
  | { kind: 'logged'; outcome: ClockInOutcome; log: ClockInLogEntry }
  | {
      kind: 'retry';
      reason: 'monev_unavailable' | 'submission_failed';
      date: string;
    };

export interface AutoClockInRunner {
  run(userId: string): Promise<AutoClockInResult>;
}

export class ClockInInvalidInputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ClockInInvalidInputError';
  }
}

export class ClockInQueueEntryNotFoundError extends Error {
  constructor(message = 'queued log rotation entry not found') {
    super(message);
    this.name = 'ClockInQueueEntryNotFoundError';
  }
}

export class ClockInUpstreamError extends Error {
  constructor(
    message = 'Monev clock-in service is unavailable',
    options?: { cause?: unknown }
  ) {
    super(message, options);
    this.name = 'ClockInUpstreamError';
  }
}

export interface ClockInService {
  dryRun(
    userId: string,
    logRotationEntryId?: string
  ): Promise<ClockInDryRunResult>;
  execute(
    userId: string,
    input?: ClockInExecutionInput
  ): Promise<ClockInExecutionResult>;
  listLogs(userId: string): Promise<ClockInLogEntry[]>;
}
