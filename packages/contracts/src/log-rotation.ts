export type LogRotationEntry = {
  id: string;
  activityLog: string;
  lessonLearned: string;
  obstacles: string;
  position: number;
  used: boolean;
  usedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

export type LogRotationFields = {
  activityLog: string;
  lessonLearned: string;
  obstacles: string;
};

export type CreateLogRotationEntryInput = LogRotationFields & {
  userId: string;
};

export type UpdateLogRotationEntryInput = Partial<LogRotationFields> & {
  userId: string;
  entryId: string;
  used?: boolean;
};

export type DeleteLogRotationEntryInput = {
  userId: string;
  entryId: string;
};

export type ReorderLogRotationEntriesInput = {
  userId: string;
  entryIds: string[];
};

export const MIN_LOG_ROTATION_FIELD_LENGTH = 100;

export const MAX_LOG_ROTATION_BULK_ENTRIES = 100;

export type BulkCreateLogRotationEntriesInput = {
  userId: string;
  entries: LogRotationFields[];
};

export class InvalidLogRotationInputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InvalidLogRotationInputError';
  }
}

export class LogRotationEntryNotFoundError extends Error {
  constructor(message: string = 'log rotation entry not found') {
    super(message);
    this.name = 'LogRotationEntryNotFoundError';
  }
}

export interface LogRotationService {
  listEntries(userId: string): Promise<LogRotationEntry[]>;
  createEntry(input: CreateLogRotationEntryInput): Promise<LogRotationEntry>;
  bulkCreateEntries(
    input: BulkCreateLogRotationEntriesInput
  ): Promise<LogRotationEntry[]>;
  updateEntry(input: UpdateLogRotationEntryInput): Promise<LogRotationEntry>;
  deleteEntry(input: DeleteLogRotationEntryInput): Promise<void>;
  reorderEntries(
    input: ReorderLogRotationEntriesInput
  ): Promise<LogRotationEntry[]>;
}
