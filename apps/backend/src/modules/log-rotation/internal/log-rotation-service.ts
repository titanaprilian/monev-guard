import { randomUUID } from 'node:crypto';
import { and, asc, eq, sql } from 'drizzle-orm';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import {
  InvalidLogRotationInputError,
  LogRotationEntryNotFoundError,
  MAX_LOG_ROTATION_BULK_ENTRIES,
  MIN_LOG_ROTATION_FIELD_LENGTH,
  type BulkCreateLogRotationEntriesInput,
  type CreateLogRotationEntryInput,
  type DeleteLogRotationEntryInput,
  type LogRotationEntry,
  type LogRotationService,
  type ReorderLogRotationEntriesInput,
  type UpdateLogRotationEntryInput,
} from '@repo/contracts';
import { logRotationEntries, type LogRotationEntryRow } from '@repo/db';

type TextField = 'activityLog' | 'lessonLearned' | 'obstacles';

const FIELD_LABELS: Record<TextField, string> = {
  activityLog: 'activityLog',
  lessonLearned: 'lessonLearned',
  obstacles: 'obstacles',
};

function parseTextField(field: TextField, raw: unknown): string {
  const value = typeof raw === 'string' ? raw : '';
  if (!value.trim()) {
    throw new InvalidLogRotationInputError(
      `${FIELD_LABELS[field]} is required`
    );
  }
  if (value.length < MIN_LOG_ROTATION_FIELD_LENGTH) {
    throw new InvalidLogRotationInputError(
      `${FIELD_LABELS[field]} must be at least ${MIN_LOG_ROTATION_FIELD_LENGTH} characters`
    );
  }
  return value;
}

function parseEntryIds(rawIds: unknown): string[] {
  if (!Array.isArray(rawIds) || rawIds.length === 0) {
    throw new InvalidLogRotationInputError('entryIds must not be empty');
  }
  const seen = new Set<string>();
  const ids: string[] = [];
  for (const raw of rawIds) {
    const id = typeof raw === 'string' ? raw.trim() : '';
    if (!id) {
      throw new InvalidLogRotationInputError(
        'entryIds must not contain empty values'
      );
    }
    if (seen.has(id)) {
      throw new InvalidLogRotationInputError(
        'entryIds must not contain duplicates'
      );
    }
    seen.add(id);
    ids.push(id);
  }
  return ids;
}

function toEntry(row: LogRotationEntryRow): LogRotationEntry {
  return {
    id: row.id,
    activityLog: row.activityLog,
    lessonLearned: row.lessonLearned,
    obstacles: row.obstacles,
    position: row.position,
    used: row.used,
    usedAt: row.usedAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export function createLogRotationServiceInternal<
  THKT extends PgQueryResultHKT,
  TSchema extends Record<string, unknown> = Record<string, unknown>,
>(db: PgDatabase<THKT, TSchema>): LogRotationService {
  async function nextPosition(
    tx: Pick<typeof db, 'select'>,
    userId: string
  ): Promise<number> {
    const [row] = await tx
      .select({
        max: sql<number>`coalesce(max(${logRotationEntries.position}), 0)`,
      })
      .from(logRotationEntries)
      .where(eq(logRotationEntries.userId, userId));
    return Number(row?.max ?? 0) + 1;
  }

  return {
    async listEntries(userId: string): Promise<LogRotationEntry[]> {
      const rows = await db
        .select()
        .from(logRotationEntries)
        .where(eq(logRotationEntries.userId, userId))
        .orderBy(asc(logRotationEntries.position));
      return rows.map(toEntry);
    },

    async bulkCreateEntries(
      input: BulkCreateLogRotationEntriesInput
    ): Promise<LogRotationEntry[]> {
      if (!Array.isArray(input.entries) || input.entries.length === 0) {
        throw new InvalidLogRotationInputError('entries must not be empty');
      }
      if (input.entries.length > MAX_LOG_ROTATION_BULK_ENTRIES) {
        throw new InvalidLogRotationInputError(
          `entries must not exceed ${MAX_LOG_ROTATION_BULK_ENTRIES} items`
        );
      }
      const fields = input.entries.map((entry, index) => {
        try {
          return {
            activityLog: parseTextField('activityLog', entry.activityLog),
            lessonLearned: parseTextField('lessonLearned', entry.lessonLearned),
            obstacles: parseTextField('obstacles', entry.obstacles),
          };
        } catch (err) {
          if (err instanceof InvalidLogRotationInputError) {
            throw new InvalidLogRotationInputError(
              `Entry ${index + 1}: ${err.message}`
            );
          }
          throw err;
        }
      });

      return db.transaction(async (tx) => {
        await tx.execute(
          sql`SELECT pg_advisory_xact_lock(hashtext(${input.userId}))`
        );
        const now = new Date();
        const start = await nextPosition(tx, input.userId);
        const rows = await tx
          .insert(logRotationEntries)
          .values(
            fields.map((entry, index) => ({
              id: randomUUID(),
              userId: input.userId,
              activityLog: entry.activityLog,
              lessonLearned: entry.lessonLearned,
              obstacles: entry.obstacles,
              position: start + index,
              used: false,
              usedAt: null,
              createdAt: now,
              updatedAt: now,
            }))
          )
          .returning();
        return rows.map(toEntry);
      });
    },

    async createEntry(
      input: CreateLogRotationEntryInput
    ): Promise<LogRotationEntry> {
      const activityLog = parseTextField('activityLog', input.activityLog);
      const lessonLearned = parseTextField(
        'lessonLearned',
        input.lessonLearned
      );
      const obstacles = parseTextField('obstacles', input.obstacles);

      return db.transaction(async (tx) => {
        await tx.execute(
          sql`SELECT pg_advisory_xact_lock(hashtext(${input.userId}))`
        );
        const now = new Date();
        const [row] = await tx
          .insert(logRotationEntries)
          .values({
            id: randomUUID(),
            userId: input.userId,
            activityLog,
            lessonLearned,
            obstacles,
            position: await nextPosition(tx, input.userId),
            used: false,
            usedAt: null,
            createdAt: now,
            updatedAt: now,
          })
          .returning();
        return toEntry(row!);
      });
    },

    async updateEntry(
      input: UpdateLogRotationEntryInput
    ): Promise<LogRotationEntry> {
      const changes: Partial<Record<TextField, string>> = {};
      for (const field of [
        'activityLog',
        'lessonLearned',
        'obstacles',
      ] as const) {
        if (input[field] !== undefined) {
          changes[field] = parseTextField(field, input[field]);
        }
      }
      if (input.used !== undefined && input.used !== false) {
        throw new InvalidLogRotationInputError(
          'used can only be reset to false'
        );
      }
      if (Object.keys(changes).length === 0 && input.used === undefined) {
        throw new InvalidLogRotationInputError('no changes provided');
      }

      return db.transaction(async (tx) => {
        await tx.execute(
          sql`SELECT pg_advisory_xact_lock(hashtext(${input.userId}))`
        );
        const [existing] = await tx
          .select()
          .from(logRotationEntries)
          .where(
            and(
              eq(logRotationEntries.id, input.entryId),
              eq(logRotationEntries.userId, input.userId)
            )
          );
        if (!existing) {
          throw new LogRotationEntryNotFoundError();
        }

        const resetToQueue = input.used === false && existing.used;
        const [row] = await tx
          .update(logRotationEntries)
          .set({
            ...changes,
            ...(resetToQueue
              ? {
                  used: false,
                  usedAt: null,
                  position: await nextPosition(tx, input.userId),
                }
              : {}),
            updatedAt: new Date(),
          })
          .where(eq(logRotationEntries.id, input.entryId))
          .returning();
        return toEntry(row!);
      });
    },

    async deleteEntry(input: DeleteLogRotationEntryInput): Promise<void> {
      const deleted = await db.transaction(async (tx) => {
        await tx.execute(
          sql`SELECT pg_advisory_xact_lock(hashtext(${input.userId}))`
        );
        return tx
          .delete(logRotationEntries)
          .where(
            and(
              eq(logRotationEntries.id, input.entryId),
              eq(logRotationEntries.userId, input.userId)
            )
          )
          .returning({ id: logRotationEntries.id });
      });
      if (deleted.length === 0) {
        throw new LogRotationEntryNotFoundError();
      }
    },

    async reorderEntries(
      input: ReorderLogRotationEntriesInput
    ): Promise<LogRotationEntry[]> {
      const entryIds = parseEntryIds(input.entryIds);

      return db.transaction(async (tx) => {
        await tx.execute(
          sql`SELECT pg_advisory_xact_lock(hashtext(${input.userId}))`
        );
        const userRows = await tx
          .select()
          .from(logRotationEntries)
          .where(eq(logRotationEntries.userId, input.userId))
          .orderBy(asc(logRotationEntries.position));

        const byId = new Map(userRows.map((row) => [row.id, row]));
        for (const id of entryIds) {
          const row = byId.get(id);
          if (!row) {
            throw new LogRotationEntryNotFoundError();
          }
          if (row.used) {
            throw new InvalidLogRotationInputError(
              'cannot reorder used entries'
            );
          }
        }

        const idSet = new Set(entryIds);
        const remainingQueued = userRows
          .filter((row) => !row.used && !idSet.has(row.id))
          .map((row) => row.id);
        const orderedIds = [...entryIds, ...remainingQueued];
        const now = new Date();

        await Promise.all(
          orderedIds.map((id, index) =>
            tx
              .update(logRotationEntries)
              .set({ position: index + 1, updatedAt: now })
              .where(eq(logRotationEntries.id, id))
          )
        );

        const updated = await tx
          .select()
          .from(logRotationEntries)
          .where(eq(logRotationEntries.userId, input.userId))
          .orderBy(asc(logRotationEntries.position));
        return updated.map(toEntry);
      });
    },
  };
}
