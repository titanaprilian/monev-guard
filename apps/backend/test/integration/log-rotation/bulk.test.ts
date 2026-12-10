import { beforeAll, describe, expect, it } from 'vitest';
import { MAX_LOG_ROTATION_BULK_ENTRIES } from '@repo/contracts';
import { buildApp, request, type App } from '../../utils/app';
import { authHeaders, registerUser, type AuthResult } from '../../utils/auth';

const makePayload = (label: string) => ({
  activityLog: label,
  lessonLearned: `Lesson for ${label}`,
  obstacles: 'None',
});

const makeBulkEntries = (labels: string[]) =>
  labels.map((label) => makePayload(label));

describe('/log-rotations/bulk integration', () => {
  let app: App;

  beforeAll(async () => {
    app = await buildApp();
  });

  const bulk = (auth: AuthResult, entries: unknown) =>
    request(app, {
      method: 'POST',
      path: '/log-rotations/bulk',
      headers: authHeaders(auth.accessToken),
      body: { entries },
    });

  const create = (auth: AuthResult, label: string) =>
    request(app, {
      method: 'POST',
      path: '/log-rotations',
      headers: authHeaders(auth.accessToken),
      body: makePayload(label),
    });

  const list = (auth: AuthResult) =>
    request(app, {
      method: 'GET',
      path: '/log-rotations',
      headers: authHeaders(auth.accessToken),
    });

  const entriesFrom = (res: { body: unknown }) =>
    (
      res.body as {
        data: Array<{
          id: string;
          activityLog: string;
          lessonLearned: string;
          obstacles: string;
          position: number;
          used: boolean;
        }>;
      }
    ).data;

  it('returns 401 when unauthenticated', async () => {
    const res = await request(app, {
      method: 'POST',
      path: '/log-rotations/bulk',
      body: { entries: [makePayload('Anonymous')] },
    });
    expect(res.status).toBe(401);
  });

  it('returns 403 for admins', async () => {
    const admin = await registerUser(app, { role: 'admin' });
    const res = await bulk(admin, [makePayload('Admin')]);
    expect(res.status).toBe(403);
  });

  it('appends every entry after the existing queue with sequential positions', async () => {
    const user = await registerUser(app, { role: 'user' });
    await create(user, 'Existing one');
    await create(user, 'Existing two');

    const res = await bulk(user, makeBulkEntries(['A', 'B', 'C']));
    expect(res.status).toBe(200);

    const created = entriesFrom(res);
    expect(created).toHaveLength(3);
    expect(created.map((entry) => entry.position)).toEqual([3, 4, 5]);
    expect(created.every((entry) => entry.used === false)).toBe(true);
    expect(created.map((entry) => entry.activityLog)).toEqual(['A', 'B', 'C']);

    const listed = entriesFrom(await list(user));
    expect(listed.map((entry) => entry.activityLog)).toEqual([
      'Existing one',
      'Existing two',
      'A',
      'B',
      'C',
    ]);
    expect(listed.map((entry) => entry.position)).toEqual([1, 2, 3, 4, 5]);
  });

  it('accepts snake_case entries, trims them, and returns camelCase fields', async () => {
    const user = await registerUser(app, { role: 'user' });
    const res = await bulk(user, [
      {
        activity_log: '  Snake activity  ',
        lesson_learned: ' Snake lesson ',
        obstacles: ' Snake obstacles ',
      },
    ]);
    expect(res.status).toBe(200);

    const [created] = entriesFrom(res);
    expect(created).toMatchObject({
      activityLog: 'Snake activity',
      lessonLearned: 'Snake lesson',
      obstacles: 'Snake obstacles',
    });
  });

  it('rejects an empty array with 400', async () => {
    const user = await registerUser(app, { role: 'user' });
    const res = await bulk(user, []);
    expect(res.status).toBe(400);
    expect(entriesFrom(await list(user))).toEqual([]);
  });

  it('rejects a batch over the shared cap with 400 and inserts nothing', async () => {
    const user = await registerUser(app, { role: 'user' });
    const overCap = makeBulkEntries(
      Array.from(
        { length: MAX_LOG_ROTATION_BULK_ENTRIES + 1 },
        (_, index) => `Entry ${index + 1}`
      )
    );
    const res = await bulk(user, overCap);
    expect(res.status).toBe(400);
    expect(entriesFrom(await list(user))).toEqual([]);
  });

  it('rejects a partial-invalid batch and rolls back every row', async () => {
    const user = await registerUser(app, { role: 'user' });
    await create(user, 'Kept');

    const res = await bulk(user, [
      makePayload('Valid one'),
      { activityLog: 'Missing lesson', lessonLearned: '   ', obstacles: 'x' },
      makePayload('Valid two'),
    ]);
    expect(res.status).toBe(400);
    expect(
      (res.body as { error: { message: string } }).error.message
    ).toContain('Entry 2: lessonLearned is required');

    const listed = entriesFrom(await list(user));
    expect(listed.map((entry) => entry.activityLog)).toEqual(['Kept']);
    expect(listed.map((entry) => entry.position)).toEqual([1]);
  });

  it('scopes bulk entries to the authenticated user only', async () => {
    const first = await registerUser(app, { role: 'user' });
    const second = await registerUser(app, { role: 'user' });

    await bulk(first, makeBulkEntries(['First user A', 'First user B']));
    await bulk(second, [makePayload('Second user A')]);

    expect(entriesFrom(await list(first)).map((e) => e.activityLog)).toEqual([
      'First user A',
      'First user B',
    ]);
    expect(entriesFrom(await list(second)).map((e) => e.activityLog)).toEqual([
      'Second user A',
    ]);
  });
});
