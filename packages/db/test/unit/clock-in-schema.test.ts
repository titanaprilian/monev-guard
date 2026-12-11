import { getTableConfig } from 'drizzle-orm/pg-core';
import { describe, expect, it } from 'vitest';
import { clockInLogs, users } from '../../src/schema';

describe('clock_in_logs schema', () => {
  const config = getTableConfig(clockInLogs);

  it('contains the execution audit fields', () => {
    expect(config.name).toBe('clock_in_logs');
    expect(config.columns.map((column) => column.name).sort()).toEqual(
      [
        'id',
        'user_id',
        'date',
        'mode',
        'outcome',
        'reason',
        'log_rotation_entry_id',
        'monev_attendance_id',
        'created_at',
      ].sort()
    );
  });

  it('keeps audit rows for a surviving user when a queue item is deleted', () => {
    const userReference = config.foreignKeys.find(
      (foreignKey) => foreignKey.reference().foreignTable === users
    );
    const queueReference = config.foreignKeys.find(
      (foreignKey) => foreignKey.reference().foreignTable !== users
    );

    expect(userReference?.onDelete).toBe('cascade');
    expect(queueReference?.onDelete).toBe('set null');
    expect(
      config.columns.find((column) => column.name === 'reason')?.notNull
    ).toBe(false);
    expect(
      config.columns.find((column) => column.name === 'log_rotation_entry_id')
        ?.notNull
    ).toBe(false);
  });
});
