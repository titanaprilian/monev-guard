import { eq } from 'drizzle-orm';
import { beforeAll, describe, expect, it } from 'vitest';
import { MIN_LOG_ROTATION_FIELD_LENGTH } from '@repo/contracts';
import { logRotationEntries, refreshTokens, users } from '@repo/db';
import { buildApp, request, type App } from '../../utils/app';
import { authHeaders, registerUser, type AuthResult } from '../../utils/auth';
import { db } from '../../utils/db';

const MIN = MIN_LOG_ROTATION_FIELD_LENGTH;
const long = (label: string) => `${label} ${'x'.repeat(MIN)}`;
const valid = {
  activityLog: `  ${long('Reviewed PRs')}  `,
  lessonLearned: long('Small diffs help'),
  obstacles: long('None'),
};

describe('/log-rotations integration', () => {
  let app: App;

  beforeAll(async () => {
    app = await buildApp();
  });

  const create = (auth: AuthResult, body: object = valid) =>
    request(app, {
      method: 'POST',
      path: '/log-rotations',
      headers: authHeaders(auth.accessToken),
      body,
    });

  const entryFrom = (res: { body: unknown }) =>
    (res.body as { data: { id: string; position: number; used: boolean } })
      .data;

  it('returns 401 when unauthenticated on every endpoint', async () => {
    for (const [method, path] of [
      ['GET', '/log-rotations'],
      ['POST', '/log-rotations'],
      ['PATCH', '/log-rotations/x'],
      ['DELETE', '/log-rotations/x'],
    ] as const) {
      const res = await request(app, {
        method,
        path,
        body: method === 'GET' || method === 'DELETE' ? undefined : {},
      });
      expect(res.status, `${method} ${path}`).toBe(401);
    }
  });

  it('returns 403 for admins on every endpoint', async () => {
    const admin = await registerUser(app, { role: 'admin' });
    const owner = await registerUser(app, { role: 'user' });
    const entry = entryFrom(await create(owner));

    for (const [method, path] of [
      ['GET', '/log-rotations'],
      ['POST', '/log-rotations'],
      ['PATCH', `/log-rotations/${entry.id}`],
      ['DELETE', `/log-rotations/${entry.id}`],
    ] as const) {
      const res = await request(app, {
        method,
        path,
        headers: authHeaders(admin.accessToken),
        body: method === 'POST' || method === 'PATCH' ? valid : undefined,
      });
      expect(res.status, `${method} ${path}`).toBe(403);
    }
  });

  it('creates entries appended to the end of the queue', async () => {
    const user = await registerUser(app);
    const first = await create(user);
    const second = await create(user);

    expect(first.status).toBe(200);
    expect(first.body).toMatchObject({
      data: { activityLog: long('Reviewed PRs') },
    });
    expect(entryFrom(first).position).toBeLessThan(entryFrom(second).position);

    const list = await request(app, {
      method: 'GET',
      path: '/log-rotations',
      headers: authHeaders(user.accessToken),
    });
    const ids = (list.body as { data: { id: string }[] }).data.map((e) => e.id);
    expect(ids).toEqual([entryFrom(first).id, entryFrom(second).id]);
  });

  it.each(['activityLog', 'lessonLearned', 'obstacles'])(
    'rejects blank %s on create and edit with 400',
    async (field) => {
      const user = await registerUser(app);
      const bad = await create(user, { ...valid, [field]: '   ' });
      expect(bad.status).toBe(400);

      const entry = entryFrom(await create(user));
      const patch = await request(app, {
        method: 'PATCH',
        path: `/log-rotations/${entry.id}`,
        headers: authHeaders(user.accessToken),
        body: { [field]: '  ' },
      });
      expect(patch.status).toBe(400);
    }
  );

  it.each(['activityLog', 'lessonLearned', 'obstacles'])(
    'rejects %s shorter than the minimum on create and edit with 400',
    async (field) => {
      const user = await registerUser(app);
      const short = 'a'.repeat(MIN - 5);

      const bad = await create(user, { ...valid, [field]: `  ${short}  ` });
      expect(bad.status).toBe(400);
      expect(bad.body).toMatchObject({
        error: {
          message: expect.stringContaining(
            `${field} must be at least ${MIN} characters`
          ),
        },
      });

      const entry = entryFrom(await create(user));
      const patch = await request(app, {
        method: 'PATCH',
        path: `/log-rotations/${entry.id}`,
        headers: authHeaders(user.accessToken),
        body: { [field]: short },
      });
      expect(patch.status).toBe(400);
    }
  );

  it('accepts exactly 100 characters including leading, trailing, and internal whitespace', async () => {
    const user = await registerUser(app);
    const value = `  ${'a'.repeat(48)}\n${'b'.repeat(47)}  `;

    const res = await create(user, {
      ...valid,
      activityLog: value,
    });
    expect(res.status).toBe(200);
    expect(value).toHaveLength(MIN);
    expect(res.body).toMatchObject({ data: { activityLog: value } });
  });

  it('edits fields preserving whitespace', async () => {
    const user = await registerUser(app);
    const entry = entryFrom(await create(user));
    const updatedObstacles = ` ${long('Flaky CI')} `;
    const res = await request(app, {
      method: 'PATCH',
      path: `/log-rotations/${entry.id}`,
      headers: authHeaders(user.accessToken),
      body: { obstacles: updatedObstacles },
    });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      data: { obstacles: updatedObstacles },
    });
  });

  it('resets a used entry to the end of the queue', async () => {
    const user = await registerUser(app);
    const first = entryFrom(await create(user));
    const second = entryFrom(await create(user));
    await db
      .update(logRotationEntries)
      .set({ used: true, usedAt: new Date() })
      .where(eq(logRotationEntries.id, first.id));

    const res = await request(app, {
      method: 'PATCH',
      path: `/log-rotations/${first.id}`,
      headers: authHeaders(user.accessToken),
      body: { used: false },
    });
    const body = (
      res.body as {
        data: { used: boolean; usedAt: string | null; position: number };
      }
    ).data;
    expect(res.status).toBe(200);
    expect(body.used).toBe(false);
    expect(body.usedAt).toBeNull();
    expect(body.position).toBeGreaterThan(second.position);
  });

  it('rejects empty and used=true patches with 400', async () => {
    const user = await registerUser(app);
    const entry = entryFrom(await create(user));
    for (const body of [{}, { used: true }]) {
      const res = await request(app, {
        method: 'PATCH',
        path: `/log-rotations/${entry.id}`,
        headers: authHeaders(user.accessToken),
        body,
      });
      expect(res.status).toBe(400);
    }
  });

  it('isolates users: foreign entries are 404 and never listed', async () => {
    const owner = await registerUser(app);
    const other = await registerUser(app);
    const entry = entryFrom(await create(owner));

    const list = await request(app, {
      method: 'GET',
      path: '/log-rotations',
      headers: authHeaders(other.accessToken),
    });
    expect((list.body as { data: unknown[] }).data).toEqual([]);

    const patch = await request(app, {
      method: 'PATCH',
      path: `/log-rotations/${entry.id}`,
      headers: authHeaders(other.accessToken),
      body: { obstacles: long('hijack') },
    });
    expect(patch.status).toBe(404);

    const del = await request(app, {
      method: 'DELETE',
      path: `/log-rotations/${entry.id}`,
      headers: authHeaders(other.accessToken),
    });
    expect(del.status).toBe(404);
    expect((del.body as { error: { code: string } }).error.code).toBe(
      'LOG_ROTATION_ENTRY_NOT_FOUND'
    );

    const stillThere = await db.select().from(logRotationEntries);
    expect(stillThere).toHaveLength(1);
    expect(stillThere[0]!.obstacles).toBe(long('None'));
  });

  it('deletes own entries and cascades on user removal', async () => {
    const user = await registerUser(app);
    const entry = entryFrom(await create(user));
    await create(user);

    const del = await request(app, {
      method: 'DELETE',
      path: `/log-rotations/${entry.id}`,
      headers: authHeaders(user.accessToken),
    });
    expect(del.status).toBe(200);
    expect(await db.select().from(logRotationEntries)).toHaveLength(1);

    await db
      .delete(refreshTokens)
      .where(eq(refreshTokens.userId, user.user.id));
    await db.delete(users).where(eq(users.id, user.user.id));
    expect(await db.select().from(logRotationEntries)).toHaveLength(0);
  });
});
