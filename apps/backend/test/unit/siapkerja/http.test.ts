import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createHmac } from 'node:crypto';
import type { DbClient } from '@repo/db';
import {
  InvalidSiapkerjaCredentialsError,
  InvalidSiapkerjaInputError,
  MagangHubSsoError,
  SiapkerjaNotConnectedError,
  SiapkerjaUpstreamError,
  type SiapkerjaConnectionStatus,
  type SiapkerjaService,
} from '@repo/contracts';
import { siapkerjaRoutes } from '../../../src/modules/siapkerja/http';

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

const CONNECTED: SiapkerjaConnectionStatus = {
  connected: true,
  siapkerjaUsername: 'ani@example.com',
  lastVerifiedAt: new Date('2026-12-11T02:00:00.000Z'),
  profile: {
    fullname: 'Ani Lestari',
    mitra: 'PT Maju',
    position: 'Frontend Developer',
    participantId: 'participant-42',
    startDate: '2026-01-05',
    endDate: '2026-06-05',
    companyAddress: 'Jl. Sudirman 1',
  },
};

function makeService(
  overrides: Partial<SiapkerjaService> = {}
): SiapkerjaService {
  return {
    getConnectionStatus: vi.fn().mockResolvedValue({ connected: false }),
    connect: vi.fn().mockResolvedValue(CONNECTED),
    verify: vi.fn().mockResolvedValue(CONNECTED),
    disconnect: vi.fn().mockResolvedValue({ connected: false }),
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

describe('siapkerjaRoutes HTTP adapter (unit)', () => {
  beforeEach(() => {
    process.env.JWT_SECRET =
      process.env.JWT_SECRET || 'test-only-secret-do-not-use-in-production';
  });

  it('returns 401 when no authorization header is provided', async () => {
    const service = makeService();
    const app = siapkerjaRoutes({
      db: makeMockDbForGuard(null),
      siapkerjaService: service,
    });

    const res = await app.handle(
      new Request('http://localhost/siapkerja/connection')
    );

    expect(res.status).toBe(401);
    expect(service.getConnectionStatus).not.toHaveBeenCalled();
  });

  it('returns 403 for an admin because the endpoint is scoped to live role user', async () => {
    const service = makeService();
    const app = siapkerjaRoutes({
      db: makeMockDbForGuard(ADMIN_USER),
      siapkerjaService: service,
    });

    const res = await app.handle(
      new Request('http://localhost/siapkerja/connection', {
        headers: { Authorization: `Bearer ${signToken('u-admin', 'admin')}` },
      })
    );

    expect(res.status).toBe(403);
    expect(service.getConnectionStatus).not.toHaveBeenCalled();
  });

  it('GET returns the disconnected status envelope for the authenticated user', async () => {
    const service = makeService();
    const app = siapkerjaRoutes({
      db: makeMockDbForGuard(REGULAR_USER),
      siapkerjaService: service,
    });

    const res = await app.handle(
      new Request('http://localhost/siapkerja/connection', {
        headers: { Authorization: `Bearer ${signToken('u-regular', 'user')}` },
      })
    );

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ data: { connected: false } });
    expect(service.getConnectionStatus).toHaveBeenCalledWith('u-regular');
  });

  it('GET returns the connected status without password or ciphertext', async () => {
    const service = makeService({
      getConnectionStatus: vi.fn().mockResolvedValue(CONNECTED),
    });
    const app = siapkerjaRoutes({
      db: makeMockDbForGuard(REGULAR_USER),
      siapkerjaService: service,
    });

    const res = await app.handle(
      new Request('http://localhost/siapkerja/connection', {
        headers: { Authorization: `Bearer ${signToken('u-regular', 'user')}` },
      })
    );

    expect(res.status).toBe(200);
    const raw = await res.text();
    expect(raw).not.toContain('rahasiaku-123');
    expect(raw).not.toContain('encryptedPassword');
    const body = JSON.parse(raw) as { data: SiapkerjaConnectionStatus };
    expect(body.data).toMatchObject({
      connected: true,
      siapkerjaUsername: 'ani@example.com',
      profile: { mitra: 'PT Maju' },
    });
  });

  it('POST connects the authenticated user and passes only credentials', async () => {
    const service = makeService();
    const app = siapkerjaRoutes({
      db: makeMockDbForGuard(REGULAR_USER),
      siapkerjaService: service,
    });

    const res = await app.handle(
      new Request('http://localhost/siapkerja/connection', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${signToken('u-regular', 'user')}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          username: 'ani@example.com',
          password: 'rahasiaku-123',
        }),
      })
    );

    expect(res.status).toBe(200);
    expect(service.connect).toHaveBeenCalledWith('u-regular', {
      username: 'ani@example.com',
      password: 'rahasiaku-123',
    });
    expect(await res.text()).not.toContain('rahasiaku-123');
  });

  it('PUT connects with the same upsert semantics', async () => {
    const service = makeService();
    const app = siapkerjaRoutes({
      db: makeMockDbForGuard(REGULAR_USER),
      siapkerjaService: service,
    });

    const res = await app.handle(
      new Request('http://localhost/siapkerja/connection', {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${signToken('u-regular', 'user')}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          username: 'ani@example.com',
          password: 'rahasiaku-123',
        }),
      })
    );

    expect(res.status).toBe(200);
    expect(service.connect).toHaveBeenCalledTimes(1);
  });

  it('maps invalid credentials to 401 and invalid input to 400', async () => {
    const service = makeService({
      connect: vi
        .fn()
        .mockRejectedValueOnce(new InvalidSiapkerjaCredentialsError())
        .mockRejectedValueOnce(
          new InvalidSiapkerjaInputError('SiapKerja username is required')
        ),
    });
    const app = siapkerjaRoutes({
      db: makeMockDbForGuard(REGULAR_USER),
      siapkerjaService: service,
    });

    const invalidCredentials = await app.handle(
      new Request('http://localhost/siapkerja/connection', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${signToken('u-regular', 'user')}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ username: 'ani', password: 'wrong' }),
      })
    );
    expect(invalidCredentials.status).toBe(401);
    expect(await invalidCredentials.json()).toMatchObject({
      error: { code: 'INVALID_SIAPKERJA_CREDENTIALS' },
    });

    const invalidInput = await app.handle(
      new Request('http://localhost/siapkerja/connection', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${signToken('u-regular', 'user')}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ username: '', password: '' }),
      })
    );
    expect(invalidInput.status).toBe(400);
    expect(await invalidInput.json()).toMatchObject({
      error: { code: 'INVALID_SIAPKERJA_INPUT' },
    });
  });

  it('maps upstream failures to 502', async () => {
    const service = makeService({
      connect: vi.fn().mockRejectedValue(new SiapkerjaUpstreamError()),
    });
    const app = siapkerjaRoutes({
      db: makeMockDbForGuard(REGULAR_USER),
      siapkerjaService: service,
    });

    const res = await app.handle(
      new Request('http://localhost/siapkerja/connection', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${signToken('u-regular', 'user')}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ username: 'ani', password: 'secret' }),
      })
    );

    expect(res.status).toBe(502);
    expect(await res.json()).toMatchObject({
      error: { code: 'SIAPKERJA_UPSTREAM' },
    });
  });

  it('logs safe upstream SSO diagnostics without logging response bodies or secrets', async () => {
    const cause = new MagangHubSsoError(
      'callback',
      'Callback rejected with sensitive response details',
      {
        statusCode: 401,
        endpoint: 'ssoCallback',
        responseBody: {
          password: 'user-password',
          access_token: 'bearer-secret',
        },
      }
    );
    const service = makeService({
      connect: vi
        .fn()
        .mockRejectedValue(new SiapkerjaUpstreamError(undefined, { cause })),
    });
    const app = siapkerjaRoutes({
      db: makeMockDbForGuard(REGULAR_USER),
      siapkerjaService: service,
    });
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});

    const res = await app.handle(
      new Request('http://localhost/siapkerja/connection', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${signToken('u-regular', 'user')}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ username: 'ani', password: 'user-password' }),
      })
    );

    expect(res.status).toBe(502);
    expect(log).toHaveBeenCalledWith('SiapKerja upstream request failed', {
      step: 'callback',
      endpoint: 'ssoCallback',
      statusCode: 401,
    });
    expect(JSON.stringify(log.mock.calls)).not.toContain('user-password');
    expect(JSON.stringify(log.mock.calls)).not.toContain('bearer-secret');
    log.mockRestore();
  });

  it('POST /siapkerja/verify re-verifies the authenticated user and returns the refreshed status', async () => {
    const service = makeService();
    const app = siapkerjaRoutes({
      db: makeMockDbForGuard(REGULAR_USER),
      siapkerjaService: service,
    });

    const res = await app.handle(
      new Request('http://localhost/siapkerja/verify', {
        method: 'POST',
        headers: { Authorization: `Bearer ${signToken('u-regular', 'user')}` },
      })
    );

    expect(res.status).toBe(200);
    expect(service.verify).toHaveBeenCalledWith('u-regular');
    const body = (await res.json()) as { data: SiapkerjaConnectionStatus };
    expect(body.data).toMatchObject({
      connected: true,
      siapkerjaUsername: 'ani@example.com',
    });
  });

  it('POST /siapkerja/verify maps a missing connection to 404', async () => {
    const service = makeService({
      verify: vi.fn().mockRejectedValue(new SiapkerjaNotConnectedError()),
    });
    const app = siapkerjaRoutes({
      db: makeMockDbForGuard(REGULAR_USER),
      siapkerjaService: service,
    });

    const res = await app.handle(
      new Request('http://localhost/siapkerja/verify', {
        method: 'POST',
        headers: { Authorization: `Bearer ${signToken('u-regular', 'user')}` },
      })
    );

    expect(res.status).toBe(404);
    expect(await res.json()).toMatchObject({
      error: { code: 'SIAPKERJA_NOT_CONNECTED' },
    });
  });

  it('POST /siapkerja/verify maps rejected stored credentials to 401 and outages to 502', async () => {
    const service = makeService({
      verify: vi
        .fn()
        .mockRejectedValueOnce(new InvalidSiapkerjaCredentialsError())
        .mockRejectedValueOnce(new SiapkerjaUpstreamError()),
    });
    const app = siapkerjaRoutes({
      db: makeMockDbForGuard(REGULAR_USER),
      siapkerjaService: service,
    });

    const rejected = await app.handle(
      new Request('http://localhost/siapkerja/verify', {
        method: 'POST',
        headers: { Authorization: `Bearer ${signToken('u-regular', 'user')}` },
      })
    );
    expect(rejected.status).toBe(401);
    expect(await rejected.json()).toMatchObject({
      error: { code: 'INVALID_SIAPKERJA_CREDENTIALS' },
    });

    const outage = await app.handle(
      new Request('http://localhost/siapkerja/verify', {
        method: 'POST',
        headers: { Authorization: `Bearer ${signToken('u-regular', 'user')}` },
      })
    );
    expect(outage.status).toBe(502);
    expect(await outage.json()).toMatchObject({
      error: { code: 'SIAPKERJA_UPSTREAM' },
    });
  });

  it('DELETE /siapkerja disconnects the authenticated user', async () => {
    const service = makeService();
    const app = siapkerjaRoutes({
      db: makeMockDbForGuard(REGULAR_USER),
      siapkerjaService: service,
    });

    const res = await app.handle(
      new Request('http://localhost/siapkerja', {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${signToken('u-regular', 'user')}` },
      })
    );

    expect(res.status).toBe(200);
    expect(service.disconnect).toHaveBeenCalledWith('u-regular');
    expect(await res.json()).toEqual({ data: { connected: false } });
  });
});
