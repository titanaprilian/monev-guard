import { getTableConfig } from 'drizzle-orm/pg-core';
import { describe, expect, it } from 'vitest';
import { logRotationEntries, users } from '../../src/schema';

describe('log_rotation_entries schema', () => {
  const config = getTableConfig(logRotationEntries);

  it('uses the expected table and columns', () => {
    expect(config.name).toBe('log_rotation_entries');
    expect(config.columns.map((c) => c.name).sort()).toEqual(
      [
        'id',
        'user_id',
        'activity_log',
        'lesson_learned',
        'obstacles',
        'position',
        'used',
        'used_at',
        'created_at',
        'updated_at',
      ].sort()
    );
  });

  it('references users.id with ON DELETE CASCADE', () => {
    expect(config.foreignKeys).toHaveLength(1);
    const fk = config.foreignKeys[0]!;
    const ref = fk.reference();
    expect(ref.foreignTable).toBe(users);
    expect(ref.foreignColumns.map((c) => c.name)).toEqual(['id']);
    expect(fk.onDelete).toBe('cascade');
  });

  it('defaults used to false and leaves used_at nullable', () => {
    const byName = Object.fromEntries(config.columns.map((c) => [c.name, c]));
    expect(byName.used!.default).toBe(false);
    expect(byName.used!.notNull).toBe(true);
    expect(byName.used_at!.notNull).toBe(false);
  });
});
