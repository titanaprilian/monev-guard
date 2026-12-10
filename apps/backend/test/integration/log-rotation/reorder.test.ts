import { beforeAll, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { MIN_LOG_ROTATION_FIELD_LENGTH } from '@repo/contracts';
import { logRotationEntries } from '@repo/db';
import { buildApp, request, type App } from '../../utils/app';
import { authHeaders, registerUser, type AuthResult } from '../../utils/auth';
import { db } from '../../utils/db';

const MIN = MIN_LOG_ROTATION_FIELD_LENGTH;
const long = (label: string) => `${label} ${'x'.repeat(MIN)}`;
const makePayload = (label: string) => ({
  activityLog: long(label),
  lessonLearned: long(`Lesson for ${label}`),
  obstacles: long('None'),
});

describe('/log-rotations/reorder integration', () => {
  let app: App;

  beforeAll(async () => {
    app = await buildApp();
  });

  const create = (auth: AuthResult, label: string) =>
    request(app, {
      method: 'POST',
      path: '/log-rotations',
      headers: authHeaders(auth.accessToken),
      body: makePayload(label),
    });

  const entryFrom = (res: { body: unknown }) =>
    (
      res.body as {
        data: { id: string; position: number; activityLog: string };
      }
    ).data;

  const list = (auth: AuthResult) =>
    request(app, {
      method: 'GET',
      path: '/log-rotations',
      headers: authHeaders(auth.accessToken),
    });

  const reorder = (auth: AuthResult, entryIds: string[]) =>
    request(app, {
      method: 'PATCH',
      path: '/log-rotations/reorder',
      headers: authHeaders(auth.accessToken),
      body: { entryIds },
    });

  it('returns 401 when unauthenticated', async () => {
    const res = await request(app, {
      method: 'PATCH',
      path: '/log-rotations/reorder',
      body: { entryIds: ['a', 'b'] },
    });
    expect(res.status).toBe(401);
  });

  it('returns 403 for admins', async () => {
    const admin = await registerUser(app, { role: 'admin' });
    const res = await reorder(admin, ['a', 'b']);
    expect(res.status).toBe(403);
  });

  it('reorders queued entries in a single transaction and persists sequential positions', async () => {
    const user = await registerUser(app, { role: 'user' });
    const e1 = entryFrom(await create(user, 'First'));
    const e2 = entryFrom(await create(user, 'Second'));
    const e3 = entryFrom(await create(user, 'Third'));

    const res = await reorder(user, [e3.id, e1.id, e2.id]);
    expect(res.status).toBe(200);

    const listed = await list(user);
    expect(listed.status).toBe(200);
    const entries = (
      listed.body as { data: Array<{ id: string; position: number }> }
    ).data;
    expect(entries.map((e) => e.id)).toEqual([e3.id, e1.id, e2.id]);
    expect(entries.map((e) => e.position)).toEqual([1, 2, 3]);
  });

  it('rejects empty array, empty string IDs, and duplicate IDs with 400 without mutating', async () => {
    const user = await registerUser(app, { role: 'user' });
    const e1 = entryFrom(await create(user, 'One'));
    const e2 = entryFrom(await create(user, 'Two'));

    for (const badIds of [[], [''], ['  ', e1.id], [e1.id, e1.id]]) {
      const res = await reorder(user, badIds);
      expect(res.status, JSON.stringify(badIds)).toBe(400);
    }

    const listed = await list(user);
    const entries = (
      listed.body as { data: Array<{ id: string; position: number }> }
    ).data;
    expect(entries.map((e) => e.id)).toEqual([e1.id, e2.id]);
  });

  it('rejects non-existent IDs and another user IDs with 404 without mutating anything', async () => {
    const owner = await registerUser(app, { role: 'user' });
    const other = await registerUser(app, { role: 'user' });
    const o1 = entryFrom(await create(owner, 'Owner 1'));
    const o2 = entryFrom(await create(owner, 'Owner 2'));
    const otherEntry = entryFrom(await create(other, 'Other 1'));

    const missingRes = await reorder(owner, [o2.id, 'non-existent-id']);
    expect(missingRes.status).toBe(404);

    const crossUserRes = await reorder(owner, [o2.id, otherEntry.id]);
    expect(crossUserRes.status).toBe(404);

    const ownerListed = await list(owner);
    const ownerEntries = (
      ownerListed.body as { data: Array<{ id: string; position: number }> }
    ).data;
    expect(ownerEntries.map((e) => [e.id, e.position])).toEqual([
      [o1.id, 1],
      [o2.id, 2],
    ]);
  });

  it('rejects reordering used entries with 400 without mutating', async () => {
    const user = await registerUser(app, { role: 'user' });
    const e1 = entryFrom(await create(user, 'Queued'));
    const e2 = entryFrom(await create(user, 'Used'));
    await db
      .update(logRotationEntries)
      .set({ used: true, usedAt: new Date() })
      .where(eq(logRotationEntries.id, e2.id));

    const res = await reorder(user, [e2.id, e1.id]);
    expect(res.status).toBe(400);

    const listed = await list(user);
    const entries = (
      listed.body as { data: Array<{ id: string; position: number }> }
    ).data;
    expect(entries.map((e) => [e.id, e.position])).toEqual([
      [e1.id, 1],
      [e2.id, 2],
    ]);
  });
});
