import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createHmac } from 'node:crypto';
import type { DbClient } from '@repo/db';
import type { UsersService } from '@repo/contracts';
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
});
