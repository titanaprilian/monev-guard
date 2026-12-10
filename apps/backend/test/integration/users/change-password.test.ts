import { eq } from 'drizzle-orm';
import { beforeAll, describe, expect, it } from 'vitest';
import { refreshTokens, users } from '@repo/db';
import { buildApp, request, type App } from '../../utils/app';
import { authHeaders, registerUser } from '../../utils/auth';
import { db } from '../../utils/db';

describe('PATCH /users/:id/password integration', () => {
  let app: App;

  beforeAll(async () => {
    app = await buildApp();
  });

  it('returns 401 when unauthenticated', async () => {
    const res = await request(app, {
      method: 'PATCH',
      path: '/users/some-id/password',
      body: { password: 'new-password-123' },
    });

    expect(res.status).toBe(401);
  });

  it('returns 403 for authenticated regular user', async () => {
    const regular = await registerUser(app, { role: 'user' });

    const res = await request(app, {
      method: 'PATCH',
      path: `/users/${regular.user.id}/password`,
      headers: authHeaders(regular.accessToken),
      body: { password: 'new-password-123' },
    });

    expect(res.status).toBe(403);
    const body = res.body as { error: { code: string } };
    expect(body.error.code).toBe('FORBIDDEN');
  });

  it('returns 400 when new password is shorter than 8 characters', async () => {
    const admin = await registerUser(app, {
      email: 'admin-pwd-400@example.com',
      role: 'admin',
    });
    const target = await registerUser(app, {
      email: 'target-pwd-400@example.com',
      role: 'user',
    });

    const res = await request(app, {
      method: 'PATCH',
      path: `/users/${target.user.id}/password`,
      headers: authHeaders(admin.accessToken),
      body: { password: 'short' },
    });

    expect(res.status).toBe(400);
    const body = res.body as { error: { code: string } };
    expect(body.error.code).toBe('INVALID_USER_INPUT');
  });

  it('returns 404 when target user does not exist', async () => {
    const admin = await registerUser(app, {
      email: 'admin-pwd-404@example.com',
      role: 'admin',
    });

    const res = await request(app, {
      method: 'PATCH',
      path: '/users/non-existent-user-id/password',
      headers: authHeaders(admin.accessToken),
      body: { password: 'new-password-123' },
    });

    expect(res.status).toBe(404);
    const body = res.body as { error: { code: string } };
    expect(body.error.code).toBe('USER_NOT_FOUND');
  });

  it('updates password, revokes refresh tokens, sets sessionsValidAfter, clears lockout, and allows login with new password', async () => {
    const admin = await registerUser(app, {
      email: 'admin-pwd-ok@example.com',
      role: 'admin',
    });
    const target = await registerUser(app, {
      email: 'target-pwd-ok@example.com',
      password: 'old-password-123',
      role: 'user',
    });

    await db
      .update(users)
      .set({
        failedAttempts: 5,
        lockedUntil: new Date(Date.now() + 60 * 60 * 1000),
      })
      .where(eq(users.id, target.user.id));

    const res = await request(app, {
      method: 'PATCH',
      path: `/users/${target.user.id}/password`,
      headers: authHeaders(admin.accessToken),
      body: { password: 'brand-new-password-123' },
    });

    expect(res.status).toBe(200);

    const [updatedUser] = await db
      .select()
      .from(users)
      .where(eq(users.id, target.user.id));
    expect(updatedUser?.failedAttempts).toBe(0);
    expect(updatedUser?.lockedUntil).toBeNull();
    expect(updatedUser?.sessionsValidAfter).not.toBeNull();

    const userTokens = await db
      .select()
      .from(refreshTokens)
      .where(eq(refreshTokens.userId, target.user.id));
    expect(userTokens.length).toBeGreaterThan(0);
    expect(userTokens.every((t) => t.revoked)).toBe(true);

    const refreshRes = await request(app, {
      method: 'POST',
      path: '/auth/refresh',
      body: { refreshToken: target.refreshToken },
    });
    expect(refreshRes.status).toBe(401);

    const oldLoginRes = await request(app, {
      method: 'POST',
      path: '/auth/login',
      body: {
        email: 'target-pwd-ok@example.com',
        password: 'old-password-123',
      },
    });
    expect(oldLoginRes.status).toBe(401);

    const newLoginRes = await request(app, {
      method: 'POST',
      path: '/auth/login',
      body: {
        email: 'target-pwd-ok@example.com',
        password: 'brand-new-password-123',
      },
    });
    expect(newLoginRes.status).toBe(200);
  });

  it('allows an admin to change another admin password and their own password', async () => {
    const admin1 = await registerUser(app, {
      email: 'admin-one@example.com',
      password: 'admin1-old-password',
      role: 'admin',
    });
    const admin2 = await registerUser(app, {
      email: 'admin-two@example.com',
      password: 'admin2-old-password',
      role: 'admin',
    });

    const otherRes = await request(app, {
      method: 'PATCH',
      path: `/users/${admin2.user.id}/password`,
      headers: authHeaders(admin1.accessToken),
      body: { password: 'admin2-new-password' },
    });
    expect(otherRes.status).toBe(200);

    const admin2Login = await request(app, {
      method: 'POST',
      path: '/auth/login',
      body: {
        email: 'admin-two@example.com',
        password: 'admin2-new-password',
      },
    });
    expect(admin2Login.status).toBe(200);

    const selfRes = await request(app, {
      method: 'PATCH',
      path: `/users/${admin1.user.id}/password`,
      headers: authHeaders(admin1.accessToken),
      body: { password: 'admin1-new-password' },
    });
    expect(selfRes.status).toBe(200);

    const admin1Login = await request(app, {
      method: 'POST',
      path: '/auth/login',
      body: {
        email: 'admin-one@example.com',
        password: 'admin1-new-password',
      },
    });
    expect(admin1Login.status).toBe(200);
  });
});
