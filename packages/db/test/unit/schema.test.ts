import { getTableConfig } from 'drizzle-orm/pg-core';
import { describe, expect, it } from 'vitest';
import * as schema from '../../src/schema';

describe('db schema exports', () => {
  it('exports schema definitions', () => {
    expect(schema).toBeDefined();
  });

  it('keys pending auto-absen retries by user and date', () => {
    const config = getTableConfig(schema.autoAbsenRetryStates);

    expect(config.name).toBe('auto_absen_retry_state');
    expect(config.columns.map((column) => column.name).sort()).toEqual(
      [
        'user_id',
        'date',
        'attempts_completed',
        'scheduled_at',
        'next_attempt_at',
      ].sort()
    );
    expect(config.primaryKeys[0]?.columns.map((column) => column.name)).toEqual(
      ['user_id', 'date']
    );
    expect(config.foreignKeys[0]?.onDelete).toBe('cascade');
  });
});
