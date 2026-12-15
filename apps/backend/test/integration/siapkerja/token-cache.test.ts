import { describe, expect, it, vi, type Mock } from 'vitest';
import { eq } from 'drizzle-orm';
import {
  MagangHubUnauthorizedError,
  type MagangHubProfile,
  type MagangHubSession,
} from '@repo/contracts';
import { siapkerjaAccounts } from '@repo/db';
import { createSiapkerjaService } from '@/modules/siapkerja';
import { authHeaders, registerUser } from '../../utils/auth';
import { buildApp, request, type App } from '../../utils/app';
import { db } from '../../utils/db';

const SECRET = process.env.ENCRYPTION_SECRET ?? 'test-only-encryption-secret';
const FIVE_HOURS_MS = 5 * 60 * 60 * 1000;
const THIRTY_MINUTES_MS = 30 * 60 * 1000;
const FAR_FUTURE = new Date('2035-01-01T00:00:00.000Z');

const PROFILE: MagangHubProfile = {
  id: 'participant-42',
  name: 'Ani Lestari',
  email: 'ani@example.com',
  photoUrl: null,
  companyName: 'PT Maju',
  raw: {
    full_name: 'Ani Lestari',
    active_internship: {
      participant_id: 'participant-42',
      position: 'Frontend Developer',
      start_date: '2026-01-05',
      end_date: '2026-06-05',
      mitra: {
        name: 'PT Maju',
        address: 'Jl. Jenderal Sudirman 1, Jakarta',
      },
    },
  },
};

function b64url(value: unknown): string {
  return Buffer.from(JSON.stringify(value), 'utf8').toString('base64url');
}

function jwtWithExp(expSeconds: number): string {
  return `${b64url({ alg: 'none', typ: 'JWT' })}.${b64url({ sub: 'user-1', exp: expSeconds })}.sig`;
}

interface UpstreamStub {
  login: Mock;
  getProfile: Mock;
}

function makeUpstream(
  session: object = { accessToken: 'connect-token' }
): UpstreamStub {
  return {
    login: vi.fn().mockResolvedValue(session),
    getProfile: vi.fn().mockResolvedValue(PROFILE),
  };
}

async function setup(upstream: UpstreamStub) {
  const siapkerja = createSiapkerjaService(db, {
    magangHub: upstream,
    encryptionSecret: SECRET,
  });
  const app = await buildApp({ siapkerja });
  const auth = await registerUser(app);
  return { app, auth, siapkerja };
}

async function connectAccount(app: App, accessToken: string) {
  const res = await request(app, {
    method: 'POST',
    path: '/siapkerja/connection',
    headers: authHeaders(accessToken),
    body: { username: 'ani@example.com', password: 'rahasiaku-123' },
  });
  expect(res.status).toBe(200);
  return res;
}

async function getRow(userId: string) {
  const [row] = await db
    .select()
    .from(siapkerjaAccounts)
    .where(eq(siapkerjaAccounts.userId, userId));
  return row;
}

describe('SiapKerja Monev access token cache integration', () => {
  it('connect seeds an encrypted token with a 5-hour fallback expiry and never exposes it in the response', async () => {
    const upstream = makeUpstream({ accessToken: 'connect-token' });
    const { app, auth } = await setup(upstream);

    const before = Date.now();
    const res = await connectAccount(app, auth.accessToken);
    const after = Date.now();

    const raw = JSON.stringify(res.body);
    expect(raw).not.toContain('connect-token');
    expect(raw).not.toContain('encryptedAccessToken');
    expect(raw).not.toContain('v1:');

    const row = await getRow(auth.user.id);
    expect(row).toBeDefined();
    expect(row!.encryptedAccessToken).toMatch(/^v1:/);
    expect(row!.encryptedAccessToken).not.toContain('connect-token');
    expect(row!.accessTokenExpiresAt).not.toBeNull();
    const expiry = row!.accessTokenExpiresAt!.getTime();
    expect(expiry).toBeGreaterThanOrEqual(before + FIVE_HOURS_MS - 1000);
    expect(expiry).toBeLessThanOrEqual(after + FIVE_HOURS_MS + 1000);
  });

  it('reuses the seeded token in withMonevAccess without another SSO login', async () => {
    const upstream = makeUpstream({ accessToken: 'connect-token' });
    const { app, auth, siapkerja } = await setup(upstream);
    await connectAccount(app, auth.accessToken);
    upstream.login.mockClear();

    const access = await siapkerja.withMonevAccess(
      auth.user.id,
      async (value) => value
    );

    expect(access).toEqual({
      kind: 'ready',
      accessToken: 'connect-token',
      participantId: 'participant-42',
    });
    expect(upstream.login).not.toHaveBeenCalled();
  });

  it('resolves the stored expiry from expiresAt before the JWT exp claim', async () => {
    const jwtExpMs = new Date('2030-01-01T00:00:00.000Z').getTime();
    const upstream = makeUpstream({
      accessToken: jwtWithExp(jwtExpMs / 1000),
      expiresAt: '2031-06-15T12:00:00.000Z',
    });
    const { app, auth } = await setup(upstream);
    await connectAccount(app, auth.accessToken);

    const row = await getRow(auth.user.id);
    expect(row!.accessTokenExpiresAt?.toISOString()).toBe(
      '2031-06-15T12:00:00.000Z'
    );
  });

  it('resolves the stored expiry from the JWT exp claim when expiresAt is absent', async () => {
    const jwtExpMs = new Date('2030-01-01T00:00:00.000Z').getTime();
    const upstream = makeUpstream({ accessToken: jwtWithExp(jwtExpMs / 1000) });
    const { app, auth } = await setup(upstream);
    const token = jwtWithExp(jwtExpMs / 1000);
    const res = await connectAccount(app, auth.accessToken);
    expect(JSON.stringify(res.body)).not.toContain(token);

    const row = await getRow(auth.user.id);
    expect(row!.accessTokenExpiresAt?.getTime()).toBe(jwtExpMs);
  });

  it('runs a fresh SSO login and persists the new token when the cached token expired', async () => {
    const upstream = makeUpstream({ accessToken: 'connect-token' });
    const { app, auth, siapkerja } = await setup(upstream);
    await connectAccount(app, auth.accessToken);
    const seeded = await getRow(auth.user.id);

    await db
      .update(siapkerjaAccounts)
      .set({ accessTokenExpiresAt: new Date(Date.now() - 1000) })
      .where(eq(siapkerjaAccounts.userId, auth.user.id));
    upstream.login.mockResolvedValue({
      accessToken: 'fresh-token',
      expiresAt: FAR_FUTURE.toISOString(),
    });
    upstream.login.mockClear();

    const access = await siapkerja.withMonevAccess(
      auth.user.id,
      async (value) => value
    );

    expect(access).toMatchObject({ accessToken: 'fresh-token' });
    expect(upstream.login).toHaveBeenCalledTimes(1);
    const after = await getRow(auth.user.id);
    expect(after!.encryptedAccessToken).not.toBe(seeded!.encryptedAccessToken);
    expect(after!.encryptedAccessToken).toMatch(/^v1:/);
    expect(after!.accessTokenExpiresAt?.getTime()).toBe(FAR_FUTURE.getTime());

    upstream.login.mockClear();
    const cached = await siapkerja.withMonevAccess(
      auth.user.id,
      async (value) => value
    );
    expect(cached).toMatchObject({ accessToken: 'fresh-token' });
    expect(upstream.login).not.toHaveBeenCalled();
  });

  it('refreshes when the cached token is inside the 30-minute safety buffer', async () => {
    const upstream = makeUpstream({ accessToken: 'connect-token' });
    const { app, auth, siapkerja } = await setup(upstream);
    await connectAccount(app, auth.accessToken);

    await db
      .update(siapkerjaAccounts)
      .set({
        accessTokenExpiresAt: new Date(Date.now() + THIRTY_MINUTES_MS - 60_000),
      })
      .where(eq(siapkerjaAccounts.userId, auth.user.id));
    upstream.login.mockResolvedValue({ accessToken: 'fresh-token' });
    upstream.login.mockClear();

    const access = await siapkerja.withMonevAccess(
      auth.user.id,
      async (value) => value
    );

    expect(access).toMatchObject({ accessToken: 'fresh-token' });
    expect(upstream.login).toHaveBeenCalledTimes(1);
  });

  it('falls back to a fresh SSO login when the stored ciphertext is corrupt', async () => {
    const upstream = makeUpstream({ accessToken: 'connect-token' });
    const { app, auth, siapkerja } = await setup(upstream);
    await connectAccount(app, auth.accessToken);

    await db
      .update(siapkerjaAccounts)
      .set({
        encryptedAccessToken: 'corrupt-not-a-ciphertext',
        accessTokenExpiresAt: FAR_FUTURE,
      })
      .where(eq(siapkerjaAccounts.userId, auth.user.id));
    upstream.login.mockResolvedValue({ accessToken: 'fresh-token' });
    upstream.login.mockClear();

    const access = await siapkerja.withMonevAccess(
      auth.user.id,
      async (value) => value
    );

    expect(access).toMatchObject({ accessToken: 'fresh-token' });
    expect(upstream.login).toHaveBeenCalledTimes(1);
    const row = await getRow(auth.user.id);
    expect(row!.encryptedAccessToken).toMatch(/^v1:/);
    expect(row!.encryptedAccessToken).not.toBe('corrupt-not-a-ciphertext');
  });

  it('verify refreshes the cached token and disconnect removes it with the row', async () => {
    const upstream = makeUpstream({ accessToken: 'connect-token' });
    const { app, auth, siapkerja } = await setup(upstream);
    await connectAccount(app, auth.accessToken);
    const seeded = await getRow(auth.user.id);

    upstream.login.mockResolvedValue({ accessToken: 'verified-token' });
    const verifyRes = await request(app, {
      method: 'POST',
      path: '/siapkerja/verify',
      headers: authHeaders(auth.accessToken),
    });
    expect(verifyRes.status).toBe(200);
    expect(JSON.stringify(verifyRes.body)).not.toContain('verified-token');

    const afterVerify = await getRow(auth.user.id);
    expect(afterVerify!.encryptedAccessToken).not.toBe(
      seeded!.encryptedAccessToken
    );

    upstream.login.mockClear();
    const access = await siapkerja.withMonevAccess(
      auth.user.id,
      async (value) => value
    );
    expect(access).toMatchObject({ accessToken: 'verified-token' });
    expect(upstream.login).not.toHaveBeenCalled();

    const deleteRes = await request(app, {
      method: 'DELETE',
      path: '/siapkerja',
      headers: authHeaders(auth.accessToken),
    });
    expect(deleteRes.status).toBe(200);
    expect(await getRow(auth.user.id)).toBeUndefined();
  });

  it('coalesces concurrent expired-cache calls onto one SSO login against the real database', async () => {
    const upstream = makeUpstream({ accessToken: 'connect-token' });
    const { app, auth, siapkerja } = await setup(upstream);
    await connectAccount(app, auth.accessToken);
    await db
      .update(siapkerjaAccounts)
      .set({ accessTokenExpiresAt: new Date(Date.now() - 1000) })
      .where(eq(siapkerjaAccounts.userId, auth.user.id));

    let resolveLogin!: (session: MagangHubSession) => void;
    upstream.login.mockImplementation(
      () =>
        new Promise<MagangHubSession>((resolve) => {
          resolveLogin = resolve;
        })
    );
    upstream.login.mockClear();

    const calls = [
      siapkerja.withMonevAccess(auth.user.id, async (value) => value),
      siapkerja.withMonevAccess(auth.user.id, async (value) => value),
    ];
    await vi.waitFor(() => expect(upstream.login).toHaveBeenCalledTimes(1));
    await new Promise((resolve) => setImmediate(resolve));
    expect(upstream.login).toHaveBeenCalledTimes(1);

    resolveLogin({
      accessToken: 'fresh-token',
      expiresAt: FAR_FUTURE.toISOString(),
    });
    const results = await Promise.all(calls);

    expect(upstream.login).toHaveBeenCalledTimes(1);
    for (const access of results) {
      expect(access).toMatchObject({ accessToken: 'fresh-token' });
    }
    const row = await getRow(auth.user.id);
    expect(row!.encryptedAccessToken).toMatch(/^v1:/);
    expect(row!.encryptedAccessToken).not.toContain('fresh-token');
  });

  it('recovers concurrent cached-token 401s with one fresh login and persists the new token', async () => {
    const upstream = makeUpstream({ accessToken: 'connect-token' });
    const { app, auth, siapkerja } = await setup(upstream);
    await connectAccount(app, auth.accessToken);
    const seeded = await getRow(auth.user.id);

    let resolveLogin!: (session: MagangHubSession) => void;
    upstream.login.mockImplementation(
      () =>
        new Promise<MagangHubSession>((resolve) => {
          resolveLogin = resolve;
        })
    );
    upstream.login.mockClear();

    const run = async (access: { kind: string; accessToken?: string }) => {
      if (access.kind !== 'ready') throw new Error('expected ready access');
      if (access.accessToken === 'connect-token') {
        throw new Error('upstream call failed', {
          cause: new MagangHubUnauthorizedError(),
        });
      }
      return access.accessToken;
    };
    const calls = [
      siapkerja.withMonevAccess(auth.user.id, run),
      siapkerja.withMonevAccess(auth.user.id, run),
    ];
    await vi.waitFor(() => expect(upstream.login).toHaveBeenCalledTimes(1));
    await new Promise((resolve) => setImmediate(resolve));
    expect(upstream.login).toHaveBeenCalledTimes(1);

    resolveLogin({
      accessToken: 'fresh-token',
      expiresAt: FAR_FUTURE.toISOString(),
    });
    await expect(Promise.all(calls)).resolves.toEqual([
      'fresh-token',
      'fresh-token',
    ]);
    expect(upstream.login).toHaveBeenCalledTimes(1);

    const row = await getRow(auth.user.id);
    expect(row!.encryptedAccessToken).not.toBe(seeded!.encryptedAccessToken);
    expect(row!.accessTokenExpiresAt?.getTime()).toBe(FAR_FUTURE.getTime());

    upstream.login.mockClear();
    const cached = await siapkerja.withMonevAccess(
      auth.user.id,
      async (value) => value
    );
    expect(cached).toMatchObject({ accessToken: 'fresh-token' });
    expect(upstream.login).not.toHaveBeenCalled();
  });
});
