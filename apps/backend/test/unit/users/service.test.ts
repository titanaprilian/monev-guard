import { describe, expect, it, vi } from 'vitest';
import type { DbClient } from '@repo/db';
import { createUsersService } from '../../../src/modules/users';

describe('UsersService (unit)', () => {
  it('returns public user directory fields without passwordHash or lockout secrets', async () => {
    const createdAt = new Date('2026-01-01T00:00:00.000Z');
    const rows = [
      {
        id: 'u-1',
        name: 'Admin User',
        email: 'admin@example.com',
        role: 'admin' as const,
        createdAt,
      },
      {
        id: 'u-2',
        name: 'Regular User',
        email: 'user@example.com',
        role: 'user' as const,
        createdAt,
      },
    ];

    const orderBy = vi.fn().mockResolvedValue(rows);
    const from = vi.fn().mockReturnValue({ orderBy });
    const select = vi.fn().mockReturnValue({ from });
    const mockDb = { select } as unknown as DbClient;

    const service = createUsersService(mockDb);
    const result = await service.listUsers();

    expect(select).toHaveBeenCalledTimes(1);
    const selectedFields = select.mock.calls[0]?.[0] as Record<string, unknown>;
    expect(Object.keys(selectedFields).sort()).toEqual([
      'createdAt',
      'email',
      'id',
      'name',
      'role',
    ]);
    expect(selectedFields).not.toHaveProperty('passwordHash');
    expect(result).toEqual(rows);
  });
});
