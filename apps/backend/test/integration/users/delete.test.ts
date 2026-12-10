import { eq } from 'drizzle-orm';
import { beforeAll, describe, expect, it } from 'vitest';
import { LastAdminDeletionError } from '@repo/contracts';
import { refreshTokens, users } from '@repo/db';
import { createUsersService } from '../../../src/modules/users';
import { buildApp, request, type App } from '../../utils/app';
import { authHeaders, registerUser } from '../../utils/auth';
import { db } from '../../utils/db';

describe('DELETE /users/:id integration', () => {
  let app: App;

  beforeAll(async () => {
    app = await buildApp();
  });

  it('returns 401 when unauthenticated', async () => {
    const res = await request(app, {
      method: 'DELETE',
      path: '/users/some-id',
    });

    expect(res.status).toBe(401);
  });

  it('returns 403 for authenticated regular user', async () => {
    const regular = await registerUser(app, { role: 'user' });
    const other = await registerUser(app, {
      email: 'other-del-403@example.com',
      role: 'user',
    });

    const res = await request(app, {
      method: 'DELETE',
      path: `/users/${other.user.id}`,
      headers: authHeaders(regular.accessToken),
    });

    expect(res.status).toBe(403);
    expect((res.body as { error: { code: string } }).error.code).toBe(
      'FORBIDDEN'
    );
  });

  it('returns 404 when target user does not exist', async () => {
    const admin = await registerUser(app, {
      email: 'admin-del-404@example.com',
      role: 'admin',
    });

    const res = await request(app, {
      method: 'DELETE',
      path: '/users/non-existent-user-id',
      headers: authHeaders(admin.accessToken),
    });

    expect(res.status).toBe(404);
    expect((res.body as { error: { code: string } }).error.code).toBe(
      'USER_NOT_FOUND'
    );
  });

  it('returns 409 when admin attempts to delete their own account', async () => {
    const admin1 = await registerUser(app, {
      email: 'admin-self-del-1@example.com',
      role: 'admin',
    });
    await registerUser(app, {
      email: 'admin-self-del-2@example.com',
      role: 'admin',
    });

    const res = await request(app, {
      method: 'DELETE',
      path: `/users/${admin1.user.id}`,
      headers: authHeaders(admin1.accessToken),
    });

    expect(res.status).toBe(409);
    expect((res.body as { error: { code: string } }).error.code).toBe(
      'SELF_DELETION_NOT_ALLOWED'
    );

    const [stillExists] = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.id, admin1.user.id));
    expect(stillExists).toBeDefined();
  });

  it('enforces LAST_ADMIN_DELETION when two admins concurrently delete each other', async () => {
    const admin1 = await registerUser(app, {
      email: 'concurrent-admin-1@example.com',
      role: 'admin',
    });
    const admin2 = await registerUser(app, {
      email: 'concurrent-admin-2@example.com',
      role: 'admin',
    });

    const usersService = createUsersService(db);
    const results = await Promise.allSettled([
      usersService.deleteUser({
        userId: admin2.user.id,
        actorUserId: admin1.user.id,
      }),
      usersService.deleteUser({
        userId: admin1.user.id,
        actorUserId: admin2.user.id,
      }),
    ]);

    const fulfilled = results.filter((r) => r.status === 'fulfilled');
    const rejected = results.filter((r) => r.status === 'rejected');
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect(rejected[0]?.reason).toBeInstanceOf(LastAdminDeletionError);

    const remainingAdmins = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.role, 'admin'));
    expect(remainingAdmins).toHaveLength(1);
  });

  it('hard-deletes target user and their refresh tokens atomically and frees email for reuse', async () => {
    const admin = await registerUser(app, {
      email: 'admin-del-ok@example.com',
      role: 'admin',
    });
    const target = await registerUser(app, {
      name: 'Target User',
      email: 'target-del-ok@example.com',
      role: 'user',
    });

    const tokensBefore = await db
      .select({ id: refreshTokens.id })
      .from(refreshTokens)
      .where(eq(refreshTokens.userId, target.user.id));
    expect(tokensBefore.length).toBeGreaterThan(0);

    const res = await request(app, {
      method: 'DELETE',
      path: `/users/${target.user.id}`,
      headers: authHeaders(admin.accessToken),
    });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ data: { success: true } });

    const usersAfter = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.id, target.user.id));
    expect(usersAfter).toHaveLength(0);

    const tokensAfter = await db
      .select({ id: refreshTokens.id })
      .from(refreshTokens)
      .where(eq(refreshTokens.userId, target.user.id));
    expect(tokensAfter).toHaveLength(0);

    const reuseRes = await request(app, {
      method: 'POST',
      path: '/users',
      headers: authHeaders(admin.accessToken),
      body: {
        name: 'Reused Email',
        email: 'target-del-ok@example.com',
        password: 'password123',
        role: 'user',
      },
    });
    expect(reuseRes.status).toBe(200);
  });

  it('allows deleting an admin when another admin remains', async () => {
    const admin1 = await registerUser(app, {
      email: 'admin-del-two-1@example.com',
      role: 'admin',
    });
    const admin2 = await registerUser(app, {
      email: 'admin-del-two-2@example.com',
      role: 'admin',
    });

    const res = await request(app, {
      method: 'DELETE',
      path: `/users/${admin2.user.id}`,
      headers: authHeaders(admin1.accessToken),
    });

    expect(res.status).toBe(200);
    const remaining = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.id, admin2.user.id));
    expect(remaining).toHaveLength(0);
  });
});
