import { describe, expect, it, beforeAll } from 'vitest';
import { users } from '@repo/db';
import { buildApp, request } from '../../utils/app';
import { db } from '../../utils/db';
import type { App } from '../../utils/app';

describe('POST /auth/register (removed)', () => {
  let app: App;

  beforeAll(async () => {
    app = await buildApp();
  });

  it('returns 404 and does not create any user', async () => {
    const response = await request(app, {
      method: 'POST',
      path: '/auth/register',
      body: {
        name: 'Public User',
        email: 'public@example.com',
        password: 'password123',
      },
    });

    expect(response.status).toBe(404);
    const rows = await db.select().from(users);
    expect(rows).toHaveLength(0);
  });
});
