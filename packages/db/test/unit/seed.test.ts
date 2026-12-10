import { describe, expect, it, vi } from 'vitest';
import {
  createDbClient,
  DEFAULT_DATABASE_URL,
  MIGRATIONS_FOLDER,
  seed,
} from '../../src';
import { runSeeder } from '../../src/run-seeder';

describe('db client and seeder', () => {
  it('exports default database URL, migrations folder, and creates a client', () => {
    expect(DEFAULT_DATABASE_URL).toContain('postgres://');
    expect(MIGRATIONS_FOLDER).toContain('drizzle');

    const explicitClient = createDbClient(
      'postgres://postgres:postgres@localhost:5432/custom_db'
    );
    expect(explicitClient).toBeDefined();
    expect(explicitClient.$client).toBeDefined();

    const defaultClient = createDbClient();
    expect(defaultClient).toBeDefined();
  });

  it('clears child tables before inserting deterministic users and system rows', async () => {
    const deleteCalls: unknown[] = [];
    const insertCalls: Array<{ table: unknown; rows: unknown[] }> = [];

    const mockDb = {
      delete: vi.fn(async (table: unknown) => {
        deleteCalls.push(table);
      }),
      insert: vi.fn((table: unknown) => ({
        values: vi.fn(async (rows: unknown[]) => {
          insertCalls.push({ table, rows });
        }),
      })),
    };

    await seed(mockDb as unknown as Parameters<typeof seed>[0]);

    expect(deleteCalls).toHaveLength(3);
    expect(insertCalls).toHaveLength(2);
    expect(insertCalls[0]!.rows).toHaveLength(2);
    expect(insertCalls[0]!.rows).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ email: 'test@example.com', role: 'admin' }),
        expect.objectContaining({ email: 'user@example.com', role: 'user' }),
      ])
    );
    expect(insertCalls[1]!.rows).toHaveLength(2);
  });

  it('runSeeder exits 0 on success and 1 on failure while closing db client', async () => {
    const clientMod = await import('../../src/client');
    const seedMod = await import('../../src/seed');
    const endMock = vi.fn(async () => undefined);
    const createSpy = vi
      .spyOn(clientMod, 'createDbClient')
      .mockReturnValue({ $client: { end: endMock } } as unknown as ReturnType<
        typeof createDbClient
      >);
    const seedSpy = vi.spyOn(seedMod, 'seed').mockResolvedValue(undefined);
    const exitSpy = vi
      .spyOn(process, 'exit')
      .mockImplementation((() => undefined) as never);
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    const errSpy = vi
      .spyOn(console, 'error')
      .mockImplementation(() => undefined);

    await runSeeder();
    expect(endMock).toHaveBeenCalledTimes(1);
    expect(exitSpy).toHaveBeenCalledWith(0);

    seedSpy.mockRejectedValueOnce(new Error('boom'));
    await runSeeder();
    expect(endMock).toHaveBeenCalledTimes(2);
    expect(exitSpy).toHaveBeenCalledWith(1);

    createSpy.mockRestore();
    seedSpy.mockRestore();
    exitSpy.mockRestore();
    logSpy.mockRestore();
    errSpy.mockRestore();
  });
});
