import { eq } from 'drizzle-orm';
import { beforeAll, describe, expect, it } from 'vitest';
import { refreshTokens, users } from '@repo/db';
import { buildApp, request, type App } from '../../utils/app';
import { authHeaders, registerUser } from '../../utils/auth';
import { db } from '../../utils/db';

describe('PATCH /users/:id integration', () => {
  let app: App;

  beforeAll(async () => {
    app = await buildApp();
  });

  it('returns 401 when unauthenticated', async () => {
    const res = await request(app, {
      method: 'PATCH',
      path: '/users/some-id',
      body: { name: 'Test', email: 'test@example.com', role: 'user' },
    });

    expect(res.status).toBe(401);
  });

  it('returns 403 for authenticated regular user', async () => {
    const regular = await registerUser(app, { role: 'user' });

    const res = await request(app, {
      method: 'PATCH',
      path: `/users/${regular.user.id}`,
      headers: authHeaders(regular.accessToken),
      body: { name: 'Updated', email: regular.user.email, role: 'admin' },
    });

    expect(res.status).toBe(403);
    const body = res.body as { error: { code: string } };
    expect(body.error.code).toBe('FORBIDDEN');
  });

  it('returns 400 for empty name, malformed email, or invalid role', async () => {
    const admin = await registerUser(app, {
      email: 'admin-edit-400@example.com',
      role: 'admin',
    });
    const target = await registerUser(app, {
      email: 'target-edit-400@example.com',
      role: 'user',
    });

    const emptyName = await request(app, {
      method: 'PATCH',
      path: `/users/${target.user.id}`,
      headers: authHeaders(admin.accessToken),
      body: { name: '  ', email: target.user.email, role: 'user' },
    });
    expect(emptyName.status).toBe(400);
    expect((emptyName.body as { error: { code: string } }).error.code).toBe(
      'INVALID_USER_INPUT'
    );

    const badEmail = await request(app, {
      method: 'PATCH',
      path: `/users/${target.user.id}`,
      headers: authHeaders(admin.accessToken),
      body: { name: 'Valid Name', email: 'not-an-email', role: 'user' },
    });
    expect(badEmail.status).toBe(400);

    const badRole = await request(app, {
      method: 'PATCH',
      path: `/users/${target.user.id}`,
      headers: authHeaders(admin.accessToken),
      body: {
        name: 'Valid Name',
        email: target.user.email,
        role: 'superadmin',
      },
    });
    expect(badRole.status).toBe(400);
  });

  it('returns 404 when target user does not exist', async () => {
    const admin = await registerUser(app, {
      email: 'admin-edit-404@example.com',
      role: 'admin',
    });

    const res = await request(app, {
      method: 'PATCH',
      path: '/users/non-existent-user-id',
      headers: authHeaders(admin.accessToken),
      body: { name: 'Valid Name', email: 'valid@example.com', role: 'user' },
    });

    expect(res.status).toBe(404);
    expect((res.body as { error: { code: string } }).error.code).toBe(
      'USER_NOT_FOUND'
    );
  });

  it('returns 409 when changing email to an already registered email', async () => {
    const admin = await registerUser(app, {
      email: 'admin-edit-dup@example.com',
      role: 'admin',
    });
    const other = await registerUser(app, {
      email: 'existing-other@example.com',
      role: 'user',
    });
    const target = await registerUser(app, {
      email: 'target-edit-dup@example.com',
      role: 'user',
    });

    const res = await request(app, {
      method: 'PATCH',
      path: `/users/${target.user.id}`,
      headers: authHeaders(admin.accessToken),
      body: {
        name: 'Target User',
        email: other.user.email.toUpperCase(),
        role: 'user',
      },
    });

    expect(res.status).toBe(409);
    expect((res.body as { error: { code: string } }).error.code).toBe(
      'EMAIL_ALREADY_EXISTS'
    );
  });

  it('returns 409 on self-demotion even when another admin exists', async () => {
    const admin1 = await registerUser(app, {
      email: 'admin-self-1@example.com',
      role: 'admin',
    });
    await registerUser(app, {
      email: 'admin-self-2@example.com',
      role: 'admin',
    });

    const res = await request(app, {
      method: 'PATCH',
      path: `/users/${admin1.user.id}`,
      headers: authHeaders(admin1.accessToken),
      body: {
        name: admin1.user.name ?? 'Admin One',
        email: admin1.user.email,
        role: 'user',
      },
    });

    expect(res.status).toBe(409);
    expect((res.body as { error: { code: string } }).error.code).toBe(
      'SELF_DEMOTION_NOT_ALLOWED'
    );
  });

  it('leaves active sessions and refresh tokens intact on name-only edit', async () => {
    const admin = await registerUser(app, {
      email: 'admin-name-only@example.com',
      role: 'admin',
    });
    const target = await registerUser(app, {
      name: 'Original Name',
      email: 'target-name-only@example.com',
      role: 'user',
    });

    const res = await request(app, {
      method: 'PATCH',
      path: `/users/${target.user.id}`,
      headers: authHeaders(admin.accessToken),
      body: {
        name: '  Updated Name  ',
        email: target.user.email,
        role: 'user',
      },
    });

    expect(res.status).toBe(200);
    const body = res.body as {
      data: { id: string; name?: string; email: string; role: string };
    };
    expect(body.data.name).toBe('Updated Name');

    const [updatedUser] = await db
      .select()
      .from(users)
      .where(eq(users.id, target.user.id));
    expect(updatedUser?.sessionsValidAfter).toBeNull();

    const userTokens = await db
      .select()
      .from(refreshTokens)
      .where(eq(refreshTokens.userId, target.user.id));
    expect(userTokens.length).toBeGreaterThan(0);
    expect(userTokens.every((t) => !t.revoked)).toBe(true);

    const refreshRes = await request(app, {
      method: 'POST',
      path: '/auth/refresh',
      body: { refreshToken: target.refreshToken },
    });
    expect(refreshRes.status).toBe(200);
  });

  it('updates sessionsValidAfter and revokes refresh tokens when email or role changes', async () => {
    const admin = await registerUser(app, {
      email: 'admin-revoke@example.com',
      role: 'admin',
    });
    const target = await registerUser(app, {
      name: 'Target User',
      email: 'target-revoke@example.com',
      role: 'user',
    });

    const res = await request(app, {
      method: 'PATCH',
      path: `/users/${target.user.id}`,
      headers: authHeaders(admin.accessToken),
      body: {
        name: 'Target User',
        email: 'target-renamed@example.com',
        role: 'admin',
      },
    });

    expect(res.status).toBe(200);

    const [updatedUser] = await db
      .select()
      .from(users)
      .where(eq(users.id, target.user.id));
    expect(updatedUser?.email).toBe('target-renamed@example.com');
    expect(updatedUser?.role).toBe('admin');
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
  });
});
