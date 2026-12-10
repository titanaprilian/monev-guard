import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createHmac } from 'node:crypto';
import type { DbClient } from '@repo/db';
import {
  EmailAlreadyExistsError,
  InvalidUserInputError,
  UserNotFoundError,
  type UsersService,
} from '@repo/contracts';
import { usersRoutes } from '../../../src/modules/users/http';

function signToken(sub: string, role: 'admin' | 'user'): string {
  const secret =
    process.env.JWT_SECRET || 'test-only-secret-do-not-use-in-production';
  const header = Buffer.from(
    JSON.stringify({ alg: 'HS256', typ: 'JWT' })
  ).toString('base64url');
  const exp = Math.floor(Date.now() / 1000) + 900;
  const payload = Buffer.from(JSON.stringify({ sub, role, exp })).toString(
    'base64url'
  );
  const sig = createHmac('sha256', secret)
    .update(`${header}.${payload}`)
    .digest('base64url');
  return `${header}.${payload}.${sig}`;
}

function makeMockDbForGuard(
  userRow: {
    id: string;
    name: string | null;
    email: string;
    role: 'admin' | 'user';
    createdAt: Date;
  } | null
): DbClient {
  const where = vi.fn().mockResolvedValue(userRow ? [userRow] : []);
  const from = vi.fn().mockReturnValue({ where });
  const select = vi.fn().mockReturnValue({ from });
  return { select } as unknown as DbClient;
}

describe('usersRoutes HTTP adapter (unit)', () => {
  beforeEach(() => {
    process.env.JWT_SECRET =
      process.env.JWT_SECRET || 'test-only-secret-do-not-use-in-production';
  });

  it('returns 401 when no authorization header is provided', async () => {
    const db = makeMockDbForGuard(null);
    const usersService: UsersService = {
      listUsers: vi.fn(),
      createUser: vi.fn(),
      changeUserPassword: vi.fn(),
    };
    const app = usersRoutes({ db, usersService });

    const res = await app.handle(new Request('http://localhost/users'));
    expect(res.status).toBe(401);
    expect(usersService.listUsers).not.toHaveBeenCalled();
  });

  it('returns 403 when live DB role is user even if JWT claims admin', async () => {
    const db = makeMockDbForGuard({
      id: 'u-1',
      name: 'Downgraded',
      email: 'user@example.com',
      role: 'user',
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
    });
    const usersService: UsersService = {
      listUsers: vi.fn(),
      createUser: vi.fn(),
      changeUserPassword: vi.fn(),
    };
    const app = usersRoutes({ db, usersService });
    const token = signToken('u-1', 'admin');

    const res = await app.handle(
      new Request('http://localhost/users', {
        headers: { Authorization: `Bearer ${token}` },
      })
    );
    expect(res.status).toBe(403);
    expect(usersService.listUsers).not.toHaveBeenCalled();
  });

  it('returns 200 with user directory list for authenticated admin', async () => {
    const createdAt = new Date('2026-01-01T00:00:00.000Z');
    const db = makeMockDbForGuard({
      id: 'u-admin',
      name: 'Admin',
      email: 'admin@example.com',
      role: 'admin',
      createdAt,
    });
    const directory = [
      {
        id: 'u-admin',
        name: 'Admin',
        email: 'admin@example.com',
        role: 'admin' as const,
        createdAt,
      },
    ];
    const usersService: UsersService = {
      listUsers: vi.fn().mockResolvedValue(directory),
      createUser: vi.fn(),
      changeUserPassword: vi.fn(),
    };
    const app = usersRoutes({ db, usersService });
    const token = signToken('u-admin', 'admin');

    const res = await app.handle(
      new Request('http://localhost/users', {
        headers: { Authorization: `Bearer ${token}` },
      })
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      data: Array<Record<string, unknown>>;
    };
    expect(body.data).toHaveLength(1);
    expect(body.data[0]).toMatchObject({
      id: 'u-admin',
      name: 'Admin',
      email: 'admin@example.com',
      role: 'admin',
    });
    expect(body.data[0]).not.toHaveProperty('passwordHash');
  });

  it('POST /users returns 401 when unauthenticated', async () => {
    const db = makeMockDbForGuard(null);
    const usersService: UsersService = {
      listUsers: vi.fn(),
      createUser: vi.fn(),
      changeUserPassword: vi.fn(),
    };
    const app = usersRoutes({ db, usersService });

    const res = await app.handle(
      new Request('http://localhost/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'New User',
          email: 'new@example.com',
          password: 'password123',
        }),
      })
    );
    expect(res.status).toBe(401);
    expect(usersService.createUser).not.toHaveBeenCalled();
  });

  it('POST /users returns 403 when live DB role is user even if JWT claims admin', async () => {
    const db = makeMockDbForGuard({
      id: 'u-1',
      name: 'Downgraded',
      email: 'user@example.com',
      role: 'user',
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
    });
    const usersService: UsersService = {
      listUsers: vi.fn(),
      createUser: vi.fn(),
      changeUserPassword: vi.fn(),
    };
    const app = usersRoutes({ db, usersService });
    const token = signToken('u-1', 'admin');

    const res = await app.handle(
      new Request('http://localhost/users', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          name: 'New User',
          email: 'new@example.com',
          password: 'password123',
        }),
      })
    );
    expect(res.status).toBe(403);
    expect(usersService.createUser).not.toHaveBeenCalled();
  });

  it('POST /users creates user for admin and maps 400 and 409 errors', async () => {
    const createdAt = new Date('2026-01-01T00:00:00.000Z');
    const db = makeMockDbForGuard({
      id: 'u-admin',
      name: 'Admin',
      email: 'admin@example.com',
      role: 'admin',
      createdAt,
    });
    const createUser = vi
      .fn()
      .mockResolvedValueOnce({
        id: 'u-new',
        name: 'New User',
        email: 'new@example.com',
        role: 'user',
        createdAt,
      })
      .mockRejectedValueOnce(new InvalidUserInputError('invalid email'))
      .mockRejectedValueOnce(
        new EmailAlreadyExistsError('email already exists')
      );

    const usersService: UsersService = {
      listUsers: vi.fn(),
      createUser,
      changeUserPassword: vi.fn(),
    };
    const app = usersRoutes({ db, usersService });
    const token = signToken('u-admin', 'admin');

    const okRes = await app.handle(
      new Request('http://localhost/users', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          name: 'New User',
          email: 'new@example.com',
          password: 'password123',
        }),
      })
    );
    expect(okRes.status).toBe(200);
    const okBody = (await okRes.json()) as { data: Record<string, unknown> };
    expect(okBody.data).toMatchObject({
      id: 'u-new',
      name: 'New User',
      email: 'new@example.com',
      role: 'user',
    });

    const badRes = await app.handle(
      new Request('http://localhost/users', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          name: 'New User',
          email: 'bad',
          password: 'password123',
        }),
      })
    );
    expect(badRes.status).toBe(400);
    const badBody = (await badRes.json()) as { error: { code: string } };
    expect(badBody.error.code).toBe('INVALID_USER_INPUT');

    const conflictRes = await app.handle(
      new Request('http://localhost/users', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          name: 'New User',
          email: 'new@example.com',
          password: 'password123',
        }),
      })
    );
    expect(conflictRes.status).toBe(409);
    const conflictBody = (await conflictRes.json()) as {
      error: { code: string };
    };
    expect(conflictBody.error.code).toBe('EMAIL_ALREADY_EXISTS');
  });

  it('PATCH /users/:id/password enforces admin guard and maps 400, 404, and 200', async () => {
    const db = makeMockDbForGuard({
      id: 'u-admin',
      name: 'Admin',
      email: 'admin@example.com',
      role: 'admin',
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
    });
    const changeUserPassword = vi
      .fn()
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(
        new InvalidUserInputError('password must be at least 8 characters')
      )
      .mockRejectedValueOnce(new UserNotFoundError());
    const usersService: UsersService = {
      listUsers: vi.fn(),
      createUser: vi.fn(),
      changeUserPassword,
    };
    const app = usersRoutes({ db, usersService });
    const token = signToken('u-admin', 'admin');

    const unauthRes = await app.handle(
      new Request('http://localhost/users/u-2/password', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: 'new-password-123' }),
      })
    );
    expect(unauthRes.status).toBe(401);

    const okRes = await app.handle(
      new Request('http://localhost/users/u-2/password', {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ password: 'new-password-123' }),
      })
    );
    expect(okRes.status).toBe(200);
    expect(changeUserPassword).toHaveBeenCalledWith({
      userId: 'u-2',
      password: 'new-password-123',
    });

    const badRes = await app.handle(
      new Request('http://localhost/users/u-2/password', {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ password: 'short' }),
      })
    );
    expect(badRes.status).toBe(400);
    const badBody = (await badRes.json()) as { error: { code: string } };
    expect(badBody.error.code).toBe('INVALID_USER_INPUT');

    const notFoundRes = await app.handle(
      new Request('http://localhost/users/missing/password', {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ password: 'new-password-123' }),
      })
    );
    expect(notFoundRes.status).toBe(404);
    const notFoundBody = (await notFoundRes.json()) as {
      error: { code: string };
    };
    expect(notFoundBody.error.code).toBe('USER_NOT_FOUND');
  });
});
