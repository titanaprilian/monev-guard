import { afterEach, describe, expect, it, vi } from 'vitest';
import type { MagangHubClient, MagangHubProfile } from '@repo/contracts';
import type { DbClient, SiapkerjaAccountRow } from '@repo/db';
import { createSiapkerjaService } from '../../../src/modules/siapkerja';
import { createPasswordCipher } from '../../../src/modules/siapkerja/internal/encryption';

const SECRET = 'test-secret-with-enough-entropy';
const cipher = createPasswordCipher(SECRET);
const PROFILE: MagangHubProfile = {
  id: 'participant-42',
  name: 'Ani Lestari',
  email: 'ani@example.com',
  photoUrl: null,
  companyName: 'PT Maju',
  programName: 'Internship',
  mentorName: null,
  raw: {},
};
const FIVE_HOURS_MS = 5 * 60 * 60 * 1000;
const THIRTY_MINUTES_MS = 30 * 60 * 1000;
const FAR_FUTURE = new Date('2035-01-01T00:00:00.000Z');

function b64url(value: unknown): string {
  return Buffer.from(JSON.stringify(value), 'utf8').toString('base64url');
}

function jwtWithExp(expSeconds: number): string {
  return `${b64url({ alg: 'none', typ: 'JWT' })}.${b64url({ sub: 'user-1', exp: expSeconds })}.sig`;
}

interface FakeDb {
  db: DbClient;
  getRow: () => SiapkerjaAccountRow | null;
  setRow: (row: SiapkerjaAccountRow) => void;
  clearRow: () => void;
}

function createDb(): FakeDb {
  let row: SiapkerjaAccountRow | null = null;

  const selectChain = {
    from: vi.fn().mockReturnValue({
      where: vi.fn().mockImplementation(async () => (row ? [row] : [])),
    }),
  };
  const returning = vi.fn().mockImplementation(async () => (row ? [row] : []));
  const insertChain = {
    values: vi.fn().mockImplementation((value: SiapkerjaAccountRow) => {
      row = value;
      return {
        onConflictDoUpdate: vi
          .fn()
          .mockImplementation(({ set }: { set: object }) => {
            row = { ...row, ...set } as SiapkerjaAccountRow;
            return { returning };
          }),
        returning,
      };
    }),
  };
  const updateChain = {
    set: vi.fn().mockImplementation((set: object) => ({
      where: vi.fn().mockImplementation(() => {
        if (row) {
          row = { ...row, ...set } as SiapkerjaAccountRow;
        }
        const result = [row];
        return {
          returning: vi.fn().mockImplementation(async () => result),
          then: (resolve: (value: unknown) => void) => resolve(result),
        };
      }),
    })),
  };
  const deleteChain = {
    where: vi.fn().mockImplementation(async () => {
      row = null;
      return [];
    }),
  };

  return {
    db: {
      select: vi.fn().mockReturnValue(selectChain),
      insert: vi.fn().mockReturnValue(insertChain),
      update: vi.fn().mockReturnValue(updateChain),
      delete: vi.fn().mockReturnValue(deleteChain),
    } as unknown as DbClient,
    getRow: () => row,
    setRow: (next) => {
      row = next;
    },
    clearRow: () => {
      row = null;
    },
  };
}

function createMagangHub(
  session: { accessToken: string; expiresAt?: string | null } = {
    accessToken: 'ephemeral-access-token',
  }
) {
  const login = vi.fn().mockResolvedValue(session);
  const getProfile = vi.fn().mockResolvedValue(PROFILE);
  return {
    client: { login, getProfile } as unknown as Pick<
      MagangHubClient,
      'login' | 'getProfile'
    >,
    login,
    getProfile,
  };
}

function createService(
  db: DbClient,
  client: ReturnType<typeof createMagangHub>['client']
) {
  return createSiapkerjaService(db, {
    magangHub: client,
    encryptionSecret: SECRET,
  });
}

function legacyRow(
  overrides: Partial<SiapkerjaAccountRow> = {}
): SiapkerjaAccountRow {
  const now = new Date();
  return {
    userId: 'user-1',
    siapkerjaUsername: 'ani@example.com',
    encryptedPassword: cipher.encrypt('private-password'),
    encryptedAccessToken: null,
    accessTokenExpiresAt: null,
    lastVerifiedAt: now,
    fullname: 'Ani Lestari',
    mitra: null,
    position: null,
    participantId: 'participant-42',
    startDate: null,
    endDate: null,
    companyAddress: null,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  } as SiapkerjaAccountRow;
}

afterEach(() => {
  vi.useRealTimers();
});

describe('SiapKerja Monev access token cache', () => {
  it('connect seeds an encrypted cached token with a 5-hour fallback expiry and never exposes it', async () => {
    const loginAt = new Date('2026-01-01T00:00:00.000Z');
    vi.useFakeTimers();
    vi.setSystemTime(loginAt);
    const { db, getRow } = createDb();
    const { client } = createMagangHub({ accessToken: 'seeded-token' });
    const service = createService(db, client);

    const status = await service.connect('user-1', {
      username: 'ani@example.com',
      password: 'private-password',
    });
    const row = getRow();

    expect(row?.encryptedAccessToken).toMatch(/^v1:/);
    expect(row?.encryptedAccessToken).not.toContain('seeded-token');
    expect(cipher.decrypt(row!.encryptedAccessToken!)).toBe('seeded-token');
    expect(row?.accessTokenExpiresAt?.getTime()).toBe(
      loginAt.getTime() + FIVE_HOURS_MS
    );
    expect(status).not.toHaveProperty('encryptedAccessToken');
    expect(status).not.toHaveProperty('accessTokenExpiresAt');
    expect(JSON.stringify(status)).not.toContain('seeded-token');
  });

  it('connect resolves expiry from expiresAt first, then the JWT exp claim', async () => {
    const jwtExpMs = new Date('2030-01-01T00:00:00.000Z').getTime();

    const first = createDb();
    const firstHub = createMagangHub({
      accessToken: jwtWithExp(jwtExpMs / 1000),
      expiresAt: '2031-06-15T12:00:00.000Z',
    });
    await createService(first.db, firstHub.client).connect('user-1', {
      username: 'ani@example.com',
      password: 'private-password',
    });
    expect(first.getRow()?.accessTokenExpiresAt?.toISOString()).toBe(
      '2031-06-15T12:00:00.000Z'
    );

    const second = createDb();
    const secondHub = createMagangHub({
      accessToken: jwtWithExp(jwtExpMs / 1000),
    });
    await createService(second.db, secondHub.client).connect('user-1', {
      username: 'ani@example.com',
      password: 'private-password',
    });
    expect(second.getRow()?.accessTokenExpiresAt?.getTime()).toBe(jwtExpMs);
  });

  it('reuses the cached token without an SSO login while valid beyond the 30-minute buffer', async () => {
    const { db, getRow } = createDb();
    const { client, login } = createMagangHub({ accessToken: 'cached-token' });
    const service = createService(db, client);
    await service.connect('user-1', {
      username: 'ani@example.com',
      password: 'private-password',
    });
    expect(getRow()?.encryptedAccessToken).toBeTruthy();

    const context = await service.withMonevAccess(
      'user-1',
      async (access) => access
    );

    expect(context).toEqual({
      kind: 'ready',
      accessToken: 'cached-token',
      participantId: 'participant-42',
    });
    expect(login).toHaveBeenCalledTimes(1);
  });

  it('runs a fresh SSO login and persists the new token when no cached token exists', async () => {
    const fake = createDb();
    fake.setRow(legacyRow());
    const { client, login } = createMagangHub({
      accessToken: 'fresh-token',
      expiresAt: FAR_FUTURE.toISOString(),
    });
    const service = createService(fake.db, client);

    const context = await service.withMonevAccess(
      'user-1',
      async (access) => access
    );

    expect(context).toEqual({
      kind: 'ready',
      accessToken: 'fresh-token',
      participantId: 'participant-42',
    });
    expect(login).toHaveBeenCalledWith({
      email: 'ani@example.com',
      password: 'private-password',
    });
    const row = fake.getRow();
    expect(cipher.decrypt(row!.encryptedAccessToken!)).toBe('fresh-token');
    expect(row?.accessTokenExpiresAt?.getTime()).toBe(FAR_FUTURE.getTime());

    const second = await service.withMonevAccess(
      'user-1',
      async (access) => access
    );
    expect(second).toEqual(context);
    expect(login).toHaveBeenCalledTimes(1);
  });

  it('refreshes when the cached token is within 30 minutes of expiry or expired', async () => {
    const now = new Date('2026-01-01T12:00:00.000Z');
    vi.useFakeTimers();
    vi.setSystemTime(now);
    const fake = createDb();
    fake.setRow(
      legacyRow({
        encryptedAccessToken: cipher.encrypt('stale-token'),
        accessTokenExpiresAt: new Date(now.getTime() + THIRTY_MINUTES_MS - 1),
      })
    );
    const { client, login } = createMagangHub({
      accessToken: 'fresh-token',
      expiresAt: FAR_FUTURE.toISOString(),
    });
    const service = createService(fake.db, client);

    const context = await service.withMonevAccess(
      'user-1',
      async (access) => access
    );

    expect(context).toMatchObject({
      kind: 'ready',
      accessToken: 'fresh-token',
    });
    expect(login).toHaveBeenCalledTimes(1);
    expect(cipher.decrypt(fake.getRow()!.encryptedAccessToken!)).toBe(
      'fresh-token'
    );
  });

  it('does not reuse a token expiring exactly 30 minutes from now', async () => {
    const now = new Date('2026-01-01T12:00:00.000Z');
    vi.useFakeTimers();
    vi.setSystemTime(now);
    const fake = createDb();
    fake.setRow(
      legacyRow({
        encryptedAccessToken: cipher.encrypt('boundary-token'),
        accessTokenExpiresAt: new Date(now.getTime() + THIRTY_MINUTES_MS),
      })
    );
    const { client, login } = createMagangHub({ accessToken: 'fresh-token' });
    const service = createService(fake.db, client);

    const context = await service.withMonevAccess(
      'user-1',
      async (access) => access
    );

    expect(context).toMatchObject({ accessToken: 'fresh-token' });
    expect(login).toHaveBeenCalledTimes(1);
  });

  it('falls back to a fresh SSO login when the stored ciphertext is corrupt', async () => {
    const fake = createDb();
    fake.setRow(
      legacyRow({
        encryptedAccessToken: 'corrupt-not-a-ciphertext',
        accessTokenExpiresAt: FAR_FUTURE,
      })
    );
    const { client, login } = createMagangHub({ accessToken: 'fresh-token' });
    const service = createService(fake.db, client);

    const context = await service.withMonevAccess(
      'user-1',
      async (access) => access
    );

    expect(context).toMatchObject({
      kind: 'ready',
      accessToken: 'fresh-token',
    });
    expect(login).toHaveBeenCalledTimes(1);
    expect(cipher.decrypt(fake.getRow()!.encryptedAccessToken!)).toBe(
      'fresh-token'
    );
  });

  it('verify refreshes the cached token so later Monev access needs no login', async () => {
    const fake = createDb();
    fake.setRow(
      legacyRow({
        encryptedAccessToken: cipher.encrypt('old-token'),
        accessTokenExpiresAt: new Date(Date.now() - 1000),
      })
    );
    const { client, login } = createMagangHub({
      accessToken: 'verified-token',
    });
    const service = createService(fake.db, client);

    await service.verify('user-1');
    login.mockClear();

    const context = await service.withMonevAccess(
      'user-1',
      async (access) => access
    );

    expect(context).toMatchObject({
      kind: 'ready',
      accessToken: 'verified-token',
    });
    expect(login).not.toHaveBeenCalled();
  });

  it('disconnect removes the account row including the cached token', async () => {
    const fake = createDb();
    fake.setRow(
      legacyRow({
        encryptedAccessToken: cipher.encrypt('cached-token'),
        accessTokenExpiresAt: FAR_FUTURE,
      })
    );
    const { client } = createMagangHub();
    const service = createService(fake.db, client);

    const status = await service.disconnect('user-1');

    expect(status).toEqual({ connected: false });
    expect(fake.getRow()).toBeNull();
  });

  it('still returns unconfigured when the account has no participant id', async () => {
    const fake = createDb();
    fake.setRow(
      legacyRow({
        participantId: null,
        encryptedAccessToken: cipher.encrypt('cached-token'),
        accessTokenExpiresAt: FAR_FUTURE,
      })
    );
    const { client, login } = createMagangHub();
    const service = createService(fake.db, client);

    const context = await service.withMonevAccess(
      'user-1',
      async (access) => access
    );

    expect(context).toEqual({ kind: 'unconfigured' });
    expect(login).not.toHaveBeenCalled();
  });
});
