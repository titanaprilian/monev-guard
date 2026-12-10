import { beforeAll, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { users } from '@repo/db';
import { buildApp, request, type App } from '../../utils/app';
import { authHeaders, registerUser } from '../../utils/auth';
import { db } from '../../utils/db';

describe('GET /users integration', () => {
  let app: App;

  beforeAll(async () => {
    app = await buildApp();
  });

  it('returns 401 when unauthenticated', async () => {
    const res = await request(app, {
      method: 'GET',
      path: '/users',
    });

    expect(res.status).toBe(401);
  });

  it('returns 403 for authenticated regular user', async () => {
    const { accessToken } = await registerUser(app, { role: 'user' });

    const res = await request(app, {
      method: 'GET',
      path: '/users',
      headers: authHeaders(accessToken),
    });

    expect(res.status).toBe(403);
    const body = res.body as { error: { code: string } };
    expect(body.error.code).toBe('FORBIDDEN');
  });

  it('returns 403 when an admin is downgraded to user in DB after token issuance', async () => {
    const { user, accessToken } = await registerUser(app, { role: 'admin' });

    await db.update(users).set({ role: 'user' }).where(eq(users.id, user.id));

    const res = await request(app, {
      method: 'GET',
      path: '/users',
      headers: authHeaders(accessToken),
    });

    expect(res.status).toBe(403);
  });

  it('returns all users without passwordHash for authenticated admin', async () => {
    const admin = await registerUser(app, {
      name: 'Admin Alice',
      email: 'alice-admin@example.com',
      role: 'admin',
    });
    const member = await registerUser(app, {
      name: 'Member Bob',
      email: 'bob-user@example.com',
      role: 'user',
    });

    const res = await request(app, {
      method: 'GET',
      path: '/users',
      headers: authHeaders(admin.accessToken),
    });

    expect(res.status).toBe(200);
    const body = res.body as {
      data: Array<{
        id: string;
        name?: string;
        email: string;
        role: string;
        createdAt: string;
        passwordHash?: string;
        failedAttempts?: number;
        lockedUntil?: string | null;
        sessionsValidAfter?: string | null;
      }>;
    };

    expect(body.data).toHaveLength(2);
    const emails = body.data.map((u) => u.email);
    expect(emails).toContain(admin.user.email);
    expect(emails).toContain(member.user.email);

    for (const row of body.data) {
      expect(row.id).toBeTruthy();
      expect(row.createdAt).toBeTruthy();
      expect(['admin', 'user']).toContain(row.role);
      expect(row.passwordHash).toBeUndefined();
      expect(row.failedAttempts).toBeUndefined();
      expect(row.lockedUntil).toBeUndefined();
      expect(row.sessionsValidAfter).toBeUndefined();
    }
  });
});
