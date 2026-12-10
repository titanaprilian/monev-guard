import { createHmac } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import {
  InvalidLogRotationInputError,
  LogRotationEntryNotFoundError,
  type LogRotationService,
} from '@repo/contracts';
import type { DbClient } from '@repo/db';
import { logRotationRoutes } from '../../../src/modules/log-rotation/http';

const SECRET = 'test-only-secret-do-not-use-in-production';

function token(sub: string): string {
  process.env.JWT_SECRET ||= SECRET;
  const enc = (o: object) =>
    Buffer.from(JSON.stringify(o)).toString('base64url');
  const head = enc({ alg: 'HS256', typ: 'JWT' });
  const body = enc({ sub, exp: Math.floor(Date.now() / 1000) + 900 });
  const sig = createHmac('sha256', process.env.JWT_SECRET!)
    .update(`${head}.${body}`)
    .digest('base64url');
  return `${head}.${body}.${sig}`;
}

function dbWithRole(role: 'admin' | 'user'): DbClient {
  const where = vi.fn().mockResolvedValue([
    {
      id: 'u1',
      name: 'U',
      email: 'u@example.com',
      role,
      createdAt: new Date(),
    },
  ]);
  return {
    select: () => ({ from: () => ({ where }) }),
  } as unknown as DbClient;
}

function makeService(): LogRotationService {
  return {
    listEntries: vi.fn().mockResolvedValue([]),
    createEntry: vi.fn(),
    updateEntry: vi.fn(),
    deleteEntry: vi.fn(),
    reorderEntries: vi.fn().mockResolvedValue([]),
  };
}

const auth = () => ({ authorization: `Bearer ${token('u1')}` });

describe('logRotationRoutes HTTP adapter (unit)', () => {
  it('returns 403 for admins without touching the service', async () => {
    const service = makeService();
    const app = logRotationRoutes({
      db: dbWithRole('admin'),
      logRotationService: service,
    });
    const res = await app.handle(
      new Request('http://localhost/log-rotations', { headers: auth() })
    );
    expect(res.status).toBe(403);
    expect(service.listEntries).not.toHaveBeenCalled();
  });

  it('scopes list to the authenticated user id', async () => {
    const service = makeService();
    const app = logRotationRoutes({
      db: dbWithRole('user'),
      logRotationService: service,
    });
    const res = await app.handle(
      new Request('http://localhost/log-rotations', { headers: auth() })
    );
    expect(res.status).toBe(200);
    expect(service.listEntries).toHaveBeenCalledWith('u1');
  });

  it('maps domain errors to 400 and 404', async () => {
    const service = makeService();
    vi.mocked(service.createEntry).mockRejectedValue(
      new InvalidLogRotationInputError('activityLog is required')
    );
    vi.mocked(service.deleteEntry).mockRejectedValue(
      new LogRotationEntryNotFoundError()
    );
    const app = logRotationRoutes({
      db: dbWithRole('user'),
      logRotationService: service,
    });

    const create = await app.handle(
      new Request('http://localhost/log-rotations', {
        method: 'POST',
        headers: { ...auth(), 'content-type': 'application/json' },
        body: JSON.stringify({}),
      })
    );
    expect(create.status).toBe(400);

    const del = await app.handle(
      new Request('http://localhost/log-rotations/x', {
        method: 'DELETE',
        headers: auth(),
      })
    );
    expect(del.status).toBe(404);
  });

  it('routes PATCH /log-rotations/reorder to reorderEntries for users and rejects admins with 403', async () => {
    const service = makeService();
    const adminApp = logRotationRoutes({
      db: dbWithRole('admin'),
      logRotationService: service,
    });
    const adminRes = await adminApp.handle(
      new Request('http://localhost/log-rotations/reorder', {
        method: 'PATCH',
        headers: { ...auth(), 'content-type': 'application/json' },
        body: JSON.stringify({ entryIds: ['e2', 'e1'] }),
      })
    );
    expect(adminRes.status).toBe(403);
    expect(service.reorderEntries).not.toHaveBeenCalled();

    const userApp = logRotationRoutes({
      db: dbWithRole('user'),
      logRotationService: service,
    });
    const userRes = await userApp.handle(
      new Request('http://localhost/log-rotations/reorder', {
        method: 'PATCH',
        headers: { ...auth(), 'content-type': 'application/json' },
        body: JSON.stringify({ entryIds: ['e2', 'e1'] }),
      })
    );
    expect(userRes.status).toBe(200);
    expect(service.reorderEntries).toHaveBeenCalledWith({
      userId: 'u1',
      entryIds: ['e2', 'e1'],
    });
  });

  it('maps reorderEntries domain errors to 400 and 404', async () => {
    const service = makeService();
    vi.mocked(service.reorderEntries).mockRejectedValueOnce(
      new InvalidLogRotationInputError('entryIds must not contain duplicates')
    );
    vi.mocked(service.reorderEntries).mockRejectedValueOnce(
      new LogRotationEntryNotFoundError()
    );
    const app = logRotationRoutes({
      db: dbWithRole('user'),
      logRotationService: service,
    });

    const badReq = await app.handle(
      new Request('http://localhost/log-rotations/reorder', {
        method: 'PATCH',
        headers: { ...auth(), 'content-type': 'application/json' },
        body: JSON.stringify({ entryIds: ['e1', 'e1'] }),
      })
    );
    expect(badReq.status).toBe(400);

    const notFound = await app.handle(
      new Request('http://localhost/log-rotations/reorder', {
        method: 'PATCH',
        headers: { ...auth(), 'content-type': 'application/json' },
        body: JSON.stringify({ entryIds: ['missing'] }),
      })
    );
    expect(notFound.status).toBe(404);
  });
});
