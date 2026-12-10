import { describe, expect, it } from 'vitest';
import {
  requireAdmin,
  requireAuth,
  requireRole,
} from '../../../src/modules/authentication';
import { signJwt } from '../../../src/modules/authentication/internal/jwt';

function createMockDb(userRows: unknown[]) {
  const queue = [...userRows];
  return {
    select: () => ({
      from: () => ({
        where: async () => {
          const next = queue.shift();
          return next ? [next] : [];
        },
      }),
    }),
  } as unknown as Parameters<typeof requireAuth>[0];
}

describe('authentication role guards', () => {
  it('requireAuth returns 401 when header is missing, malformed, invalid, or expired', async () => {
    const db = createMockDb([]);

    const missingSet: { status?: number | string } = {};
    const missing = await requireAuth(db, { headers: {}, set: missingSet });
    expect(missing.ok).toBe(false);
    expect(missingSet.status).toBe(401);

    const badSchemeSet: { status?: number | string } = {};
    const badScheme = await requireAuth(db, {
      headers: { authorization: 'Basic abc' },
      set: badSchemeSet,
    });
    expect(badScheme.ok).toBe(false);
    expect(badSchemeSet.status).toBe(401);

    const invalidJwtSet: { status?: number | string } = {};
    const invalidJwt = await requireAuth(db, {
      headers: { authorization: 'Bearer not-a-jwt' },
      set: invalidJwtSet,
    });
    expect(invalidJwt.ok).toBe(false);
    expect(invalidJwtSet.status).toBe(401);

    const expiredToken = signJwt({ sub: 'user-1', role: 'admin' }, -10);
    const expiredSet: { status?: number | string } = {};
    const expired = await requireAuth(db, {
      headers: { authorization: `Bearer ${expiredToken}` },
      set: expiredSet,
    });
    expect(expired.ok).toBe(false);
    expect(expiredSet.status).toBe(401);
  });

  it('requireAuth returns 401 when user does not exist in DB', async () => {
    const db = createMockDb([]);
    const token = signJwt({ sub: 'missing-user', role: 'admin' }, 60);
    const set: { status?: number | string } = {};

    const result = await requireAuth(db, {
      headers: { authorization: `Bearer ${token}` },
      set,
    });

    expect(result.ok).toBe(false);
    expect(set.status).toBe(401);
  });

  it('requireRole and requireAdmin check live DB role even when JWT claim differs', async () => {
    // JWT claims role: 'admin', but DB has live role: 'user' (downgraded)
    const downgradedDb = createMockDb([
      {
        id: 'user-1',
        name: 'Downgraded',
        email: 'user@example.com',
        role: 'user',
        createdAt: new Date('2026-01-01T00:00:00.000Z'),
      },
    ]);
    const staleAdminToken = signJwt({ sub: 'user-1', role: 'admin' }, 60);
    const set403: { status?: number | string } = {};

    const denied = await requireAdmin(downgradedDb, {
      headers: { authorization: `Bearer ${staleAdminToken}` },
      set: set403,
    });

    expect(denied.ok).toBe(false);
    expect(set403.status).toBe(403);
    if (!denied.ok) {
      expect(denied.response.error.code).toBe('FORBIDDEN');
    }

    // DB has live role: 'admin'
    const adminDb = createMockDb([
      {
        id: 'admin-1',
        name: 'Admin',
        email: 'admin@example.com',
        role: 'admin',
        createdAt: new Date('2026-01-01T00:00:00.000Z'),
      },
      {
        id: 'admin-1',
        name: 'Admin',
        email: 'admin@example.com',
        role: 'admin',
        createdAt: new Date('2026-01-01T00:00:00.000Z'),
      },
    ]);
    const adminToken = signJwt({ sub: 'admin-1', role: 'admin' }, 60);
    const set200: { status?: number | string } = {};

    const allowedAdmin = await requireAdmin(adminDb, {
      headers: { authorization: `Bearer ${adminToken}` },
      set: set200,
    });
    expect(allowedAdmin.ok).toBe(true);
    if (allowedAdmin.ok) {
      expect(allowedAdmin.user.role).toBe('admin');
    }

    const allowedMulti = await requireRole(adminDb, ['admin', 'user'], {
      headers: { authorization: `Bearer ${adminToken}` },
      set: set200,
    });
    expect(allowedMulti.ok).toBe(true);
  });
});
