import { describe, expect, it, beforeAll } from 'vitest';
import { eq } from 'drizzle-orm';
import { users } from '@repo/db';
import {
  requireAdmin,
  requireAuth,
  requireRole,
} from '../../../src/modules/authentication';
import { successResponse } from '../../../src/lib/response';
import { buildApp, request } from '../../utils/app';
import { authHeaders, registerUser } from '../../utils/auth';
import { db } from '../../utils/db';
import type { App } from '../../utils/app';

describe('Role authorization guards integration', () => {
  let app: App;

  beforeAll(async () => {
    const baseApp = await buildApp();
    app = baseApp
      .get('/test-protected/auth', async ({ headers, set }) => {
        const guard = await requireAuth(db, { headers, set });
        if (!guard.ok) return guard.response;
        return successResponse({ user: guard.user });
      })
      .get('/test-protected/admin', async ({ headers, set }) => {
        const guard = await requireAdmin(db, { headers, set });
        if (!guard.ok) return guard.response;
        return successResponse({ user: guard.user });
      })
      .get('/test-protected/user-only', async ({ headers, set }) => {
        const guard = await requireRole(db, 'user', { headers, set });
        if (!guard.ok) return guard.response;
        return successResponse({ user: guard.user });
      }) as unknown as App;
  });

  it('returns 401 when unauthenticated', async () => {
    const res = await request(app, {
      method: 'GET',
      path: '/test-protected/admin',
    });
    expect(res.status).toBe(401);
  });

  it('returns 403 when authenticated user lacks required role', async () => {
    const { accessToken } = await registerUser(app, { role: 'user' });

    const res = await request(app, {
      method: 'GET',
      path: '/test-protected/admin',
      headers: authHeaders(accessToken),
    });
    expect(res.status).toBe(403);
    const body = res.body as { error: { code: string } };
    expect(body.error.code).toBe('FORBIDDEN');
  });

  it('returns 403 when an admin is downgraded to user in DB after token issuance', async () => {
    const { user, accessToken } = await registerUser(app, { role: 'admin' });

    // Admin initially succeeds
    const okRes = await request(app, {
      method: 'GET',
      path: '/test-protected/admin',
      headers: authHeaders(accessToken),
    });
    expect(okRes.status).toBe(200);

    // Downgrade role directly in PostgreSQL
    await db.update(users).set({ role: 'user' }).where(eq(users.id, user.id));

    // Same JWT is now rejected with 403 on admin route
    const downgradedRes = await request(app, {
      method: 'GET',
      path: '/test-protected/admin',
      headers: authHeaders(accessToken),
    });
    expect(downgradedRes.status).toBe(403);

    // And accepted on user-only route with live role 'user'
    const userRes = await request(app, {
      method: 'GET',
      path: '/test-protected/user-only',
      headers: authHeaders(accessToken),
    });
    expect(userRes.status).toBe(200);
    const body = userRes.body as { data: { user: { role: string } } };
    expect(body.data.user.role).toBe('user');
  });

  it('allows any authenticated user through requireAuth', async () => {
    const { accessToken } = await registerUser(app, { role: 'user' });

    const res = await request(app, {
      method: 'GET',
      path: '/test-protected/auth',
      headers: authHeaders(accessToken),
    });
    expect(res.status).toBe(200);
    const body = res.body as { data: { user: { role: string } } };
    expect(body.data.user.role).toBe('user');
  });
});
