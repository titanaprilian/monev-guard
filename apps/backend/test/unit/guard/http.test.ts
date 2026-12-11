import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createHmac } from 'node:crypto';
import type { DbClient } from '@repo/db';
import {
  GuardRequiresSiapkerjaError,
  InvalidGuardInputError,
  type GuardConfig,
  type GuardService,
} from '@repo/contracts';
import { guardRoutes } from '../../../src/modules/guard/http';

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

const CONFIG: GuardConfig = {
  autoAbsen: false,
  clockInTime: '08:00',
  offDays: ['saturday', 'sunday'],
  skipNationalHolidays: true,
  location: null,
  latitude: null,
  longitude: null,
  siapkerjaConnected: false,
  locationFromProfile: false,
};

function makeService(overrides: Partial<GuardService> = {}): GuardService {
  return {
    getConfig: vi.fn().mockResolvedValue(CONFIG),
    updateConfig: vi.fn().mockResolvedValue(CONFIG),
    ...overrides,
  };
}

const REGULAR_USER = {
  id: 'u-regular',
  name: 'Regular',
  email: 'regular@example.com',
  role: 'user' as const,
  createdAt: new Date('2026-01-01T00:00:00.000Z'),
};

const ADMIN_USER = {
  id: 'u-admin',
  name: 'Admin',
  email: 'admin@example.com',
  role: 'admin' as const,
  createdAt: new Date('2026-01-01T00:00:00.000Z'),
};

describe('guardRoutes HTTP adapter (unit)', () => {
  beforeEach(() => {
    process.env.JWT_SECRET =
      process.env.JWT_SECRET || 'test-only-secret-do-not-use-in-production';
  });

  it('returns 401 without an authorization header', async () => {
    const service = makeService();
    const app = guardRoutes({
      db: makeMockDbForGuard(null),
      guardService: service,
    });

    const res = await app.handle(new Request('http://localhost/guard'));

    expect(res.status).toBe(401);
    expect(service.getConfig).not.toHaveBeenCalled();
  });

  it('returns 403 for an admin because the endpoint is scoped to role user', async () => {
    const service = makeService();
    const app = guardRoutes({
      db: makeMockDbForGuard(ADMIN_USER),
      guardService: service,
    });

    const res = await app.handle(
      new Request('http://localhost/guard', {
        headers: { Authorization: `Bearer ${signToken('u-admin', 'admin')}` },
      })
    );

    expect(res.status).toBe(403);
    expect(service.getConfig).not.toHaveBeenCalled();
  });

  it('GET returns the authenticated user guard configuration', async () => {
    const service = makeService();
    const app = guardRoutes({
      db: makeMockDbForGuard(REGULAR_USER),
      guardService: service,
    });

    const res = await app.handle(
      new Request('http://localhost/guard', {
        headers: { Authorization: `Bearer ${signToken('u-regular', 'user')}` },
      })
    );

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ data: CONFIG });
    expect(service.getConfig).toHaveBeenCalledWith('u-regular');
  });

  it('PUT forwards the normalized guard configuration', async () => {
    const service = makeService();
    const app = guardRoutes({
      db: makeMockDbForGuard(REGULAR_USER),
      guardService: service,
    });

    const res = await app.handle(
      new Request('http://localhost/guard', {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${signToken('u-regular', 'user')}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          autoAbsen: true,
          clockInTime: '07:15',
          offDays: ['monday', 'friday'],
          skipNationalHolidays: false,
          location: '  Site A  ',
          latitude: -6.2,
          longitude: 106.8,
        }),
      })
    );

    expect(res.status).toBe(200);
    expect(service.updateConfig).toHaveBeenCalledWith('u-regular', {
      autoAbsen: true,
      clockInTime: '07:15',
      offDays: ['monday', 'friday'],
      skipNationalHolidays: false,
      location: '  Site A  ',
      latitude: -6.2,
      longitude: 106.8,
    });
  });

  it('maps invalid guard input to a 400 envelope', async () => {
    const service = makeService({
      updateConfig: vi
        .fn()
        .mockRejectedValue(new InvalidGuardInputError('invalid time')),
    });
    const app = guardRoutes({
      db: makeMockDbForGuard(REGULAR_USER),
      guardService: service,
    });

    const res = await app.handle(
      new Request('http://localhost/guard', {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${signToken('u-regular', 'user')}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ clockInTime: '25:00' }),
      })
    );

    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({
      error: { code: 'INVALID_GUARD_INPUT', message: 'invalid time' },
    });
  });

  it('maps auto-absen without SiapKerja to a 400 envelope', async () => {
    const service = makeService({
      updateConfig: vi
        .fn()
        .mockRejectedValue(new GuardRequiresSiapkerjaError()),
    });
    const app = guardRoutes({
      db: makeMockDbForGuard(REGULAR_USER),
      guardService: service,
    });

    const res = await app.handle(
      new Request('http://localhost/guard', {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${signToken('u-regular', 'user')}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ autoAbsen: true }),
      })
    );

    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({
      error: { code: 'GUARD_REQUIRES_SIAPKERJA' },
    });
  });
});
