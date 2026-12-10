import { describe, expect, it, vi } from 'vitest';
import type { DbClient } from '@repo/db';
import {
  EmailAlreadyExistsError,
  InvalidUserInputError,
  UserNotFoundError,
} from '@repo/contracts';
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

  it('creates a user with normalized email, trimmed name, hashed password, and default user role', async () => {
    const createdAt = new Date('2026-01-02T00:00:00.000Z');
    const where = vi.fn().mockResolvedValue([]);
    const from = vi.fn().mockReturnValue({ where });
    const select = vi.fn().mockReturnValue({ from });

    let insertedValues: Record<string, unknown> | undefined;
    const returning = vi.fn().mockImplementation(async () => [
      {
        id: insertedValues?.id,
        name: insertedValues?.name,
        email: insertedValues?.email,
        role: insertedValues?.role,
        createdAt,
      },
    ]);
    const values = vi.fn().mockImplementation((v: Record<string, unknown>) => {
      insertedValues = v;
      return { returning };
    });
    const insert = vi.fn().mockReturnValue({ values });

    const mockDb = { select, insert } as unknown as DbClient;
    const service = createUsersService(mockDb);

    const created = await service.createUser({
      name: '  Jane Doe  ',
      email: '  Jane.Doe@Example.COM ',
      password: 'password123',
    });

    expect(created).toEqual({
      id: expect.any(String),
      name: 'Jane Doe',
      email: 'jane.doe@example.com',
      role: 'user',
      createdAt,
    });
    expect(created).not.toHaveProperty('passwordHash');
    expect(insertedValues?.passwordHash).toBeTypeOf('string');
    expect(insertedValues?.passwordHash).not.toBe('password123');
  });

  it('creates a user with explicit admin role', async () => {
    const createdAt = new Date('2026-01-02T00:00:00.000Z');
    const where = vi.fn().mockResolvedValue([]);
    const from = vi.fn().mockReturnValue({ where });
    const select = vi.fn().mockReturnValue({ from });

    let insertedValues: Record<string, unknown> | undefined;
    const returning = vi.fn().mockImplementation(async () => [
      {
        id: insertedValues?.id,
        name: insertedValues?.name,
        email: insertedValues?.email,
        role: insertedValues?.role,
        createdAt,
      },
    ]);
    const values = vi.fn().mockImplementation((v: Record<string, unknown>) => {
      insertedValues = v;
      return { returning };
    });
    const insert = vi.fn().mockReturnValue({ values });

    const mockDb = { select, insert } as unknown as DbClient;
    const service = createUsersService(mockDb);

    const created = await service.createUser({
      name: 'Admin Two',
      email: 'admin2@example.com',
      password: 'password123',
      role: 'admin',
    });

    expect(created.role).toBe('admin');
  });

  it('throws InvalidUserInputError for invalid name, email, password, or role', async () => {
    const mockDb = {} as unknown as DbClient;
    const service = createUsersService(mockDb);

    await expect(
      service.createUser({
        name: '   ',
        email: 'valid@example.com',
        password: 'password123',
      })
    ).rejects.toBeInstanceOf(InvalidUserInputError);

    await expect(
      service.createUser({
        name: 'Valid Name',
        email: 'not-an-email',
        password: 'password123',
      })
    ).rejects.toBeInstanceOf(InvalidUserInputError);

    await expect(
      service.createUser({
        name: 'Valid Name',
        email: 'valid@example.com',
        password: 'short',
      })
    ).rejects.toBeInstanceOf(InvalidUserInputError);

    await expect(
      service.createUser({
        name: 'Valid Name',
        email: 'valid@example.com',
        password: 'password123',
        role: 'superadmin' as 'admin',
      })
    ).rejects.toBeInstanceOf(InvalidUserInputError);
  });

  it('throws EmailAlreadyExistsError when email already exists', async () => {
    const where = vi.fn().mockResolvedValue([{ id: 'existing-id' }]);
    const from = vi.fn().mockReturnValue({ where });
    const select = vi.fn().mockReturnValue({ from });
    const mockDb = { select } as unknown as DbClient;
    const service = createUsersService(mockDb);

    await expect(
      service.createUser({
        name: 'Jane Doe',
        email: 'Existing@Example.com',
        password: 'password123',
      })
    ).rejects.toBeInstanceOf(EmailAlreadyExistsError);
  });

  it('throws InvalidUserInputError when changing password with fewer than 8 characters', async () => {
    const mockDb = {} as unknown as DbClient;
    const service = createUsersService(mockDb);

    await expect(
      service.changeUserPassword({ userId: 'u-1', password: 'short' })
    ).rejects.toBeInstanceOf(InvalidUserInputError);

    await expect(
      service.changeUserPassword({ userId: 'u-1', password: '' })
    ).rejects.toBeInstanceOf(InvalidUserInputError);
  });

  it('throws UserNotFoundError when target user does not exist', async () => {
    const returning = vi.fn().mockResolvedValue([]);
    const where = vi.fn().mockReturnValue({ returning });
    const set = vi.fn().mockReturnValue({ where });
    const update = vi.fn().mockReturnValue({ set });
    const transaction = vi.fn(async (fn: (tx: unknown) => Promise<void>) =>
      fn({ update })
    );

    const mockDb = { transaction } as unknown as DbClient;
    const service = createUsersService(mockDb);

    await expect(
      service.changeUserPassword({
        userId: 'missing-user',
        password: 'new-password-123',
      })
    ).rejects.toBeInstanceOf(UserNotFoundError);
  });

  it('hashes new password, updates sessionsValidAfter, clears lockout, and revokes active refresh tokens', async () => {
    const updateCalls: Array<Record<string, unknown>> = [];
    let callIndex = 0;

    const update = vi.fn().mockImplementation(() => {
      const idx = callIndex++;
      return {
        set: vi.fn().mockImplementation((values: Record<string, unknown>) => {
          updateCalls.push(values);
          if (idx === 0) {
            return {
              where: vi.fn().mockReturnValue({
                returning: vi.fn().mockResolvedValue([{ id: 'u-1' }]),
              }),
            };
          }
          return {
            where: vi.fn().mockResolvedValue(undefined),
          };
        }),
      };
    });

    const transaction = vi.fn(async (fn: (tx: unknown) => Promise<void>) =>
      fn({ update })
    );

    const mockDb = { transaction } as unknown as DbClient;
    const service = createUsersService(mockDb);

    await service.changeUserPassword({
      userId: 'u-1',
      password: 'new-secure-password',
    });

    expect(transaction).toHaveBeenCalledTimes(1);
    expect(update).toHaveBeenCalledTimes(2);
    expect(updateCalls[0]).toMatchObject({
      failedAttempts: 0,
      lockedUntil: null,
    });
    expect(updateCalls[0]?.passwordHash).toBeTypeOf('string');
    expect(updateCalls[0]?.passwordHash).not.toBe('new-secure-password');
    expect(updateCalls[0]?.sessionsValidAfter).toBeInstanceOf(Date);
    expect(updateCalls[1]).toMatchObject({
      revoked: true,
    });
    expect(updateCalls[1]?.revokedAt).toBeInstanceOf(Date);
  });
});
