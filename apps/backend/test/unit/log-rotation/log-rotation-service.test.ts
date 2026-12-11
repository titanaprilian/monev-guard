import { describe, expect, it, vi } from 'vitest';
import type { PgDatabase } from 'drizzle-orm/pg-core';
import {
  InvalidLogRotationInputError,
  MIN_LOG_ROTATION_FIELD_LENGTH,
} from '@repo/contracts';
import { createLogRotationServiceInternal } from '../../../src/modules/log-rotation/internal/log-rotation-service';

const MIN = MIN_LOG_ROTATION_FIELD_LENGTH;
const text = (label: string) => `${label} ${'x'.repeat(MIN)}`;

type Row = Record<string, unknown>;

function fakeDb(inserted: Row[] = [], deleted: Row[] = []) {
  const tx = {
    execute: vi.fn().mockResolvedValue(undefined),
    select: vi.fn(() => ({
      from: () => ({
        where: () => Promise.resolve([{ max: 0 }]),
      }),
    })),
    insert: vi.fn(() => ({
      values: (values: Row) => ({
        returning: async () => {
          inserted.push(values);
          return [values];
        },
      }),
    })),
    delete: vi.fn(() => ({
      where: () => ({ returning: async () => deleted }),
    })),
  };
  const db = {
    transaction: (run: (tx: unknown) => unknown) => run(tx),
  };
  return { db: db as unknown as PgDatabase<never>, tx, inserted };
}

const validFields = {
  lessonLearned: text('lesson'),
  obstacles: text('obstacles'),
};

describe('log rotation service field length', () => {
  it.each(['activityLog', 'lessonLearned', 'obstacles'] as const)(
    'rejects %s shorter than 100 characters on create',
    async (field) => {
      const { db, tx } = fakeDb();
      const service = createLogRotationServiceInternal(db);

      await expect(
        service.createEntry({
          userId: 'u1',
          activityLog: text('activity'),
          lessonLearned: validFields.lessonLearned,
          obstacles: validFields.obstacles,
          [field]: 'a'.repeat(MIN - 1),
        })
      ).rejects.toThrow(`${field} must be at least ${MIN} characters`);
      expect(tx.insert).not.toHaveBeenCalled();
    }
  );

  it('counts all spaces including leading and trailing toward 100 characters', async () => {
    const { db, inserted } = fakeDb();
    const service = createLogRotationServiceInternal(db);
    const value = `  ${'a'.repeat(48)}\n${'b'.repeat(47)}  `;

    const entry = await service.createEntry({
      userId: 'u1',
      activityLog: value,
      lessonLearned: validFields.lessonLearned,
      obstacles: validFields.obstacles,
    });

    expect(value).toHaveLength(MIN);
    expect(inserted[0]!.activityLog).toBe(value);
    expect(entry.activityLog).toBe(value);
  });

  it('rejects whitespace-only fields even when 100+ spaces', async () => {
    const { db, tx } = fakeDb();
    const service = createLogRotationServiceInternal(db);

    await expect(
      service.createEntry({
        userId: 'u1',
        activityLog: ' '.repeat(MIN),
        lessonLearned: validFields.lessonLearned,
        obstacles: validFields.obstacles,
      })
    ).rejects.toThrow('activityLog is required');
    expect(tx.insert).not.toHaveBeenCalled();
  });

  it('rejects short field updates before touching the database', async () => {
    const transaction = vi.fn();
    const service = createLogRotationServiceInternal({
      transaction,
    } as unknown as PgDatabase<never>);

    await expect(
      service.updateEntry({
        userId: 'u1',
        entryId: 'e1',
        obstacles: 'too short',
      })
    ).rejects.toThrow(`obstacles must be at least ${MIN} characters`);
    expect(transaction).not.toHaveBeenCalled();
  });

  it('serializes deletion with clock-in queue consumption', async () => {
    const { db, tx } = fakeDb([], [{ id: 'e1' }]);
    const service = createLogRotationServiceInternal(db);

    await expect(
      service.deleteEntry({ userId: 'u1', entryId: 'e1' })
    ).resolves.toBeUndefined();

    expect(tx.execute).toHaveBeenCalledTimes(1);
    expect(tx.delete).toHaveBeenCalledTimes(1);
  });

  it('prefixes bulk validation errors with the entry number', async () => {
    const { db } = fakeDb();
    const service = createLogRotationServiceInternal(db);

    await expect(
      service.bulkCreateEntries({
        userId: 'u1',
        entries: [
          { activityLog: text('one'), ...validFields },
          {
            activityLog: text('two'),
            lessonLearned: 'short',
            obstacles: text('two'),
          },
        ],
      })
    ).rejects.toThrow(
      new InvalidLogRotationInputError(
        `Entry 2: lessonLearned must be at least ${MIN} characters`
      )
    );
  });
});
