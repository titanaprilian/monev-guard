import { beforeAll, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import {
  guardConfigs,
  refreshTokens,
  siapkerjaAccounts,
  users,
} from '@repo/db';
import type { App } from '../../utils/app';
import { buildApp, request } from '../../utils/app';
import { authHeaders, registerUser } from '../../utils/auth';
import { db } from '../../utils/db';

let app: App;

beforeAll(async () => {
  app = await buildApp();
});

function getPgErrorCode(error: unknown): string | undefined {
  if (typeof error !== 'object' || error === null) {
    return undefined;
  }
  if ('code' in error && typeof error.code === 'string') {
    return error.code;
  }
  if ('cause' in error) {
    return getPgErrorCode(error.cause);
  }
  return undefined;
}

async function linkSiapkerja(
  userId: string,
  companyAddress = 'Jl. Sudirman 1'
) {
  const now = new Date();
  await db.insert(siapkerjaAccounts).values({
    userId,
    siapkerjaUsername: 'ani@example.com',
    encryptedPassword: 'v1:test-ciphertext',
    lastVerifiedAt: now,
    fullname: 'Ani Lestari',
    companyAddress,
    createdAt: now,
    updatedAt: now,
  });
}

const VALID_BODY = {
  autoAbsen: false,
  clockInTime: '17:15',
  offDays: ['sunday'],
  skipNationalHolidays: false,
  location: '  Site A  ',
  latitude: -6.2,
  longitude: 106.8,
};

describe('Guard configuration integration', () => {
  it('returns documented defaults for a user with no saved configuration', async () => {
    const auth = await registerUser(app);

    const res = await request(app, {
      path: '/guard',
      headers: authHeaders(auth.accessToken),
    });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      data: {
        autoAbsen: false,
        clockInTime: '17:00',
        offDays: ['saturday', 'sunday'],
        skipNationalHolidays: true,
        location: null,
        latitude: null,
        longitude: null,
        siapkerjaConnected: false,
        locationFromProfile: false,
      },
    });
  });

  it('persists a complete configuration and returns it on the next read', async () => {
    const auth = await registerUser(app);

    const saved = await request(app, {
      method: 'PUT',
      path: '/guard',
      headers: authHeaders(auth.accessToken),
      body: VALID_BODY,
    });

    expect(saved.status).toBe(200);
    expect(saved.body).toMatchObject({
      data: {
        autoAbsen: false,
        clockInTime: '17:15',
        offDays: ['sunday'],
        skipNationalHolidays: false,
        location: 'Site A',
        latitude: -6.2,
        longitude: 106.8,
        siapkerjaConnected: false,
      },
    });

    const read = await request(app, {
      path: '/guard',
      headers: authHeaders(auth.accessToken),
    });
    expect(read.body).toEqual(saved.body);
  });

  it.each([
    ['25:00', undefined, 'INVALID_GUARD_INPUT'],
    ['7:15', undefined, 'INVALID_GUARD_INPUT'],
    ['16:59', undefined, 'INVALID_GUARD_INPUT'],
    ['23:01', undefined, 'INVALID_GUARD_INPUT'],
    ['17:00', ['funday'], 'INVALID_GUARD_INPUT'],
    ['17:00', ['monday', 'monday'], 'INVALID_GUARD_INPUT'],
  ])(
    'rejects invalid clock-in time %s or off-days %s',
    async (clockInTime, offDays, code) => {
      const auth = await registerUser(app);

      const res = await request(app, {
        method: 'PUT',
        path: '/guard',
        headers: authHeaders(auth.accessToken),
        body: {
          autoAbsen: false,
          clockInTime,
          offDays: offDays ?? ['saturday', 'sunday'],
          skipNationalHolidays: true,
        },
      });

      expect(res.status).toBe(400);
      expect(res.body).toMatchObject({ error: { code } });
    }
  );

  it.each(['17:00', '23:00'])(
    'accepts the clock-in time %s at the window boundary',
    async (clockInTime) => {
      const auth = await registerUser(app);

      const res = await request(app, {
        method: 'PUT',
        path: '/guard',
        headers: authHeaders(auth.accessToken),
        body: {
          autoAbsen: false,
          clockInTime,
          offDays: ['saturday', 'sunday'],
          skipNationalHolidays: true,
        },
      });

      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({ data: { clockInTime } });
    }
  );

  it.each([
    [{ latitude: 91, longitude: 0 }],
    [{ latitude: 0, longitude: -181 }],
    [{ latitude: -6.2 }],
    [{ longitude: 106.8 }],
  ])('rejects invalid coordinates %o', async (coordinates) => {
    const auth = await registerUser(app);

    const res = await request(app, {
      method: 'PUT',
      path: '/guard',
      headers: authHeaders(auth.accessToken),
      body: {
        autoAbsen: false,
        clockInTime: '17:00',
        offDays: ['saturday', 'sunday'],
        skipNationalHolidays: true,
        ...coordinates,
      },
    });

    expect(res.status).toBe(400);
    expect(res.body).toMatchObject({ error: { code: 'INVALID_GUARD_INPUT' } });
  });

  it('rejects auto-absen when the user has no linked SiapKerja account', async () => {
    const auth = await registerUser(app);

    const res = await request(app, {
      method: 'PUT',
      path: '/guard',
      headers: authHeaders(auth.accessToken),
      body: {
        autoAbsen: true,
        clockInTime: '17:00',
        offDays: ['saturday', 'sunday'],
        skipNationalHolidays: true,
      },
    });

    expect(res.status).toBe(400);
    expect(res.body).toMatchObject({
      error: { code: 'GUARD_REQUIRES_SIAPKERJA' },
    });
    expect(
      await db
        .select()
        .from(guardConfigs)
        .where(eq(guardConfigs.userId, auth.user.id))
    ).toHaveLength(0);
  });

  it('allows auto-absen and falls back to the SiapKerja company address', async () => {
    const auth = await registerUser(app);
    await linkSiapkerja(auth.user.id, 'Jl. Jenderal Sudirman 1, Jakarta');

    const res = await request(app, {
      method: 'PUT',
      path: '/guard',
      headers: authHeaders(auth.accessToken),
      body: {
        autoAbsen: true,
        clockInTime: '17:30',
        offDays: ['saturday', 'sunday'],
        skipNationalHolidays: true,
        latitude: -6.2,
        longitude: 106.8,
      },
    });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      data: {
        autoAbsen: true,
        clockInTime: '17:30',
        location: 'Jl. Jenderal Sudirman 1, Jakarta',
        locationFromProfile: true,
        siapkerjaConnected: true,
      },
    });

    const read = await request(app, {
      path: '/guard',
      headers: authHeaders(auth.accessToken),
    });
    expect(read.body).toEqual(res.body);
  });

  it('prefers a custom location and reverts to the profile fallback when cleared', async () => {
    const auth = await registerUser(app);
    await linkSiapkerja(auth.user.id, 'Jl. Jenderal Sudirman 1, Jakarta');

    const custom = await request(app, {
      method: 'PUT',
      path: '/guard',
      headers: authHeaders(auth.accessToken),
      body: {
        autoAbsen: true,
        clockInTime: '17:00',
        offDays: ['saturday', 'sunday'],
        skipNationalHolidays: true,
        location: 'Site B',
      },
    });
    expect(custom.body).toMatchObject({
      data: {
        location: 'Site B',
        locationFromProfile: false,
      },
    });

    const cleared = await request(app, {
      method: 'PUT',
      path: '/guard',
      headers: authHeaders(auth.accessToken),
      body: {
        autoAbsen: true,
        clockInTime: '17:00',
        offDays: ['saturday', 'sunday'],
        skipNationalHolidays: true,
        location: null,
      },
    });
    expect(cleared.body).toMatchObject({
      data: {
        location: 'Jl. Jenderal Sudirman 1, Jakarta',
        locationFromProfile: true,
      },
    });
  });

  it('denies admins and unauthenticated callers', async () => {
    const admin = await registerUser(app, { role: 'admin' });

    const adminRes = await request(app, {
      path: '/guard',
      headers: authHeaders(admin.accessToken),
    });
    expect(adminRes.status).toBe(403);

    const anonymousRes = await request(app, { path: '/guard' });
    expect(anonymousRes.status).toBe(401);
  });

  it('deletes the configuration when the owning user is deleted', async () => {
    const auth = await registerUser(app);

    await request(app, {
      method: 'PUT',
      path: '/guard',
      headers: authHeaders(auth.accessToken),
      body: VALID_BODY,
    });
    expect(await db.select().from(guardConfigs)).toHaveLength(1);

    await db
      .delete(refreshTokens)
      .where(eq(refreshTokens.userId, auth.user.id));
    await db.delete(users).where(eq(users.id, auth.user.id));

    expect(await db.select().from(guardConfigs)).toHaveLength(0);
  });

  it('enforces the database check constraints as a second line of defense', async () => {
    const auth = await registerUser(app);
    const now = new Date();

    let formatError: unknown;
    try {
      await db.insert(guardConfigs).values({
        userId: auth.user.id,
        clockInTime: '25:00',
        createdAt: now,
        updatedAt: now,
      });
    } catch (caught) {
      formatError = caught;
    }
    expect(getPgErrorCode(formatError)).toBe('23514');

    let windowError: unknown;
    try {
      await db.insert(guardConfigs).values({
        userId: auth.user.id,
        clockInTime: '16:59',
        createdAt: now,
        updatedAt: now,
      });
    } catch (caught) {
      windowError = caught;
    }
    expect(getPgErrorCode(windowError)).toBe('23514');
  });
});
