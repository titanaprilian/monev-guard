import { beforeAll, describe, expect, it } from 'vitest';
import {
  MAX_LOG_ROTATION_BULK_ENTRIES,
  MIN_LOG_ROTATION_FIELD_LENGTH,
} from '@repo/contracts';
import { buildApp, request, type App } from '../../utils/app';
import { authHeaders, registerUser, type AuthResult } from '../../utils/auth';

const MIN = MIN_LOG_ROTATION_FIELD_LENGTH;
const long = (label: string) => `${label} ${'x'.repeat(MIN)}`;
const makePayload = (label: string) => ({
  activityLog: long(label),
  lessonLearned: long(`Lesson for ${label}`),
  obstacles: long('None'),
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
    expect(created.map((entry) => entry.activityLog)).toEqual([
      long('A'),
      long('B'),
      long('C'),
    ]);

    const listed = entriesFrom(await list(user));
    expect(listed.map((entry) => entry.activityLog)).toEqual([
      long('Existing one'),
      long('Existing two'),
      long('A'),
      long('B'),
      long('C'),
    ]);
    expect(listed.map((entry) => entry.position)).toEqual([1, 2, 3, 4, 5]);
  });

  it('accepts snake_case entries and returns camelCase fields', async () => {
    const user = await registerUser(app, { role: 'user' });
    const activity = `  ${long('Snake activity')}  `;
    const lesson = ` ${long('Snake lesson')} `;
    const obstacles = ` ${long('Snake obstacles')} `;
    const res = await bulk(user, [
      {
        activity_log: activity,
        lesson_learned: lesson,
        obstacles,
      },
    ]);
    expect(res.status).toBe(200);

    const [created] = entriesFrom(res);
    expect(created).toMatchObject({
      activityLog: activity,
      lessonLearned: lesson,
      obstacles,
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
      {
        activityLog: long('Missing lesson'),
        lessonLearned: '   ',
        obstacles: long('x'),
      },
      makePayload('Valid two'),
    ]);
    expect(res.status).toBe(400);
    expect(res.body).toMatchObject({
      error: {
        message: expect.stringContaining('Entry 2: lessonLearned is required'),
      },
    });

    const listed = entriesFrom(await list(user));
    expect(listed.map((entry) => entry.activityLog)).toEqual([long('Kept')]);
    expect(listed.map((entry) => entry.position)).toEqual([1]);
  });

  it('rejects a batch with a field under the minimum and inserts nothing', async () => {
    const user = await registerUser(app, { role: 'user' });

    const res = await bulk(user, [
      makePayload('Valid'),
      {
        activityLog: long('Short lesson'),
        lessonLearned: 'a'.repeat(MIN - 1),
        obstacles: long('Short lesson'),
      },
    ]);
    expect(res.status).toBe(400);
    expect(res.body).toMatchObject({
      error: {
        message: expect.stringContaining(
          `Entry 2: lessonLearned must be at least ${MIN} characters`
        ),
      },
    });
    expect(entriesFrom(await list(user))).toEqual([]);
  });

  it('scopes bulk entries to the authenticated user only', async () => {
    const first = await registerUser(app, { role: 'user' });
    const second = await registerUser(app, { role: 'user' });

    await bulk(first, makeBulkEntries(['First user A', 'First user B']));
    await bulk(second, [makePayload('Second user A')]);

    expect(entriesFrom(await list(first)).map((e) => e.activityLog)).toEqual([
      long('First user A'),
      long('First user B'),
    ]);
    expect(entriesFrom(await list(second)).map((e) => e.activityLog)).toEqual([
      long('Second user A'),
    ]);
  });
});
