import { describe, expect, it, vi, type Mock } from 'vitest';
import { eq } from 'drizzle-orm';
import {
  MagangHubTimeoutError,
  MagangHubUnauthorizedError,
  type MagangHubProfile,
} from '@repo/contracts';
import { siapkerjaAccounts } from '@repo/db';
import { createSiapkerjaService } from '@/modules/siapkerja';
import { authHeaders, registerUser } from '../../utils/auth';
import { buildApp, request, type App } from '../../utils/app';
import { db } from '../../utils/db';

const SECRET = process.env.ENCRYPTION_SECRET ?? 'test-only-encryption-secret';
const OLD_VERIFIED_AT = new Date('2020-01-01T00:00:00.000Z');
const STORED_PASSWORD = 'rahasiaku-123';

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

interface UpstreamStub {
  login: Mock;
  getProfile: Mock;
}

function makeUpstream(): UpstreamStub {
  return {
    login: vi.fn().mockResolvedValue({ accessToken: 'upstream-token' }),
    getProfile: vi.fn().mockResolvedValue(PROFILE),
  };
}

async function buildSiapkerjaApp(upstream: UpstreamStub) {
  const siapkerja = createSiapkerjaService(db, {
    magangHub: upstream,
    encryptionSecret: SECRET,
  });
  return buildApp({ siapkerja });
}

async function connectAccount(app: App, accessToken: string) {
  const res = await request(app, {
    method: 'POST',
    path: '/siapkerja/connection',
    headers: authHeaders(accessToken),
    body: { username: 'ani@example.com', password: STORED_PASSWORD },
  });
  expect(res.status).toBe(200);
}

async function getRow(userId: string) {
  const [row] = await db
    .select()
    .from(siapkerjaAccounts)
    .where(eq(siapkerjaAccounts.userId, userId));
  return row;
}

describe('SiapKerja re-verify and disconnect integration', () => {
  it('re-verifies with the stored encrypted password and refreshes the timestamp and profile', async () => {
    const upstream = makeUpstream();
    const app = await buildSiapkerjaApp(upstream);
    const auth = await registerUser(app);
    await connectAccount(app, auth.accessToken);

    const before = await getRow(auth.user.id);
    expect(before).toBeDefined();
    await db
      .update(siapkerjaAccounts)
      .set({ lastVerifiedAt: OLD_VERIFIED_AT })
      .where(eq(siapkerjaAccounts.userId, auth.user.id));

    upstream.getProfile.mockResolvedValueOnce({
      ...PROFILE,
      companyName: 'PT Baru',
      raw: {
        ...PROFILE.raw,
        active_internship: {
          ...(PROFILE.raw.active_internship as Record<string, unknown>),
          mitra: { name: 'PT Baru', address: 'Jl. Thamrin 9' },
        },
      },
    });

    const res = await request(app, {
      method: 'POST',
      path: '/siapkerja/verify',
      headers: authHeaders(auth.accessToken),
    });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      data: {
        connected: true,
        siapkerjaUsername: 'ani@example.com',
        profile: { mitra: 'PT Baru' },
      },
    });
    expect(upstream.login).toHaveBeenLastCalledWith({
      email: 'ani@example.com',
      password: STORED_PASSWORD,
    });

    const after = await getRow(auth.user.id);
    expect(after!.encryptedPassword).toBe(before!.encryptedPassword);
    expect(after!.siapkerjaUsername).toBe('ani@example.com');
    expect(after!.mitra).toBe('PT Baru');
    expect(after!.lastVerifiedAt.getTime()).toBeGreaterThan(
      OLD_VERIFIED_AT.getTime()
    );
  });

  it('returns 404 and does not call upstream when no connection is stored', async () => {
    const upstream = makeUpstream();
    const app = await buildSiapkerjaApp(upstream);
    const auth = await registerUser(app);

    const res = await request(app, {
      method: 'POST',
      path: '/siapkerja/verify',
      headers: authHeaders(auth.accessToken),
    });

    expect(res.status).toBe(404);
    expect(res.body).toMatchObject({
      error: { code: 'SIAPKERJA_NOT_CONNECTED' },
    });
    expect(upstream.login).not.toHaveBeenCalled();
  });

  it('rejects stored credentials that stopped working without touching the row', async () => {
    const upstream = makeUpstream();
    const app = await buildSiapkerjaApp(upstream);
    const auth = await registerUser(app);
    await connectAccount(app, auth.accessToken);

    const before = await getRow(auth.user.id);
    await db
      .update(siapkerjaAccounts)
      .set({ lastVerifiedAt: OLD_VERIFIED_AT })
      .where(eq(siapkerjaAccounts.userId, auth.user.id));

    upstream.login.mockRejectedValueOnce(new MagangHubUnauthorizedError());

    const res = await request(app, {
      method: 'POST',
      path: '/siapkerja/verify',
      headers: authHeaders(auth.accessToken),
    });

    expect(res.status).toBe(401);
    expect(res.body).toMatchObject({
      error: { code: 'INVALID_SIAPKERJA_CREDENTIALS' },
    });

    const after = await getRow(auth.user.id);
    expect(after!.encryptedPassword).toBe(before!.encryptedPassword);
    expect(after!.lastVerifiedAt.getTime()).toBe(OLD_VERIFIED_AT.getTime());
  });

  it('maps upstream outages during re-verify to 502', async () => {
    const upstream = makeUpstream();
    const app = await buildSiapkerjaApp(upstream);
    const auth = await registerUser(app);
    await connectAccount(app, auth.accessToken);

    upstream.login.mockRejectedValueOnce(new MagangHubTimeoutError());

    const res = await request(app, {
      method: 'POST',
      path: '/siapkerja/verify',
      headers: authHeaders(auth.accessToken),
    });

    expect(res.status).toBe(502);
    expect(res.body).toMatchObject({
      error: { code: 'SIAPKERJA_UPSTREAM' },
    });
  });

  it('re-verifies updated credentials before overwriting the stored record', async () => {
    const upstream = makeUpstream();
    const app = await buildSiapkerjaApp(upstream);
    const auth = await registerUser(app);
    await connectAccount(app, auth.accessToken);

    const before = await getRow(auth.user.id);
    upstream.login.mockRejectedValueOnce(new MagangHubUnauthorizedError());

    const rejected = await request(app, {
      method: 'PUT',
      path: '/siapkerja/connection',
      headers: authHeaders(auth.accessToken),
      body: { username: 'baru@example.com', password: 'wrong-password' },
    });

    expect(rejected.status).toBe(401);
    const afterRejected = await getRow(auth.user.id);
    expect(afterRejected!.siapkerjaUsername).toBe('ani@example.com');
    expect(afterRejected!.encryptedPassword).toBe(before!.encryptedPassword);

    const updated = await request(app, {
      method: 'PUT',
      path: '/siapkerja/connection',
      headers: authHeaders(auth.accessToken),
      body: { username: 'baru@example.com', password: 'rahasiaku-456' },
    });

    expect(updated.status).toBe(200);
    expect(upstream.login).toHaveBeenLastCalledWith({
      email: 'baru@example.com',
      password: 'rahasiaku-456',
    });
    const afterUpdate = await getRow(auth.user.id);
    expect(afterUpdate!.siapkerjaUsername).toBe('baru@example.com');
    expect(afterUpdate!.encryptedPassword).not.toBe(before!.encryptedPassword);
    expect(afterUpdate!.encryptedPassword).toMatch(/^v1:/);
  });

  it('disconnects the linked account idempotently and reports the disconnected status', async () => {
    const upstream = makeUpstream();
    const app = await buildSiapkerjaApp(upstream);
    const auth = await registerUser(app);
    await connectAccount(app, auth.accessToken);
    expect(await getRow(auth.user.id)).toBeDefined();

    const res = await request(app, {
      method: 'DELETE',
      path: '/siapkerja',
      headers: authHeaders(auth.accessToken),
    });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ data: { connected: false } });
    expect(await getRow(auth.user.id)).toBeUndefined();

    const status = await request(app, {
      path: '/siapkerja/connection',
      headers: authHeaders(auth.accessToken),
    });
    expect(status.body).toEqual({ data: { connected: false } });

    const second = await request(app, {
      method: 'DELETE',
      path: '/siapkerja',
      headers: authHeaders(auth.accessToken),
    });
    expect(second.status).toBe(200);
    expect(second.body).toEqual({ data: { connected: false } });
  });

  it('denies admins and anonymous callers on the new routes', async () => {
    const upstream = makeUpstream();
    const app = await buildSiapkerjaApp(upstream);
    const admin = await registerUser(app, { role: 'admin' });

    const verifyAdmin = await request(app, {
      method: 'POST',
      path: '/siapkerja/verify',
      headers: authHeaders(admin.accessToken),
    });
    expect(verifyAdmin.status).toBe(403);

    const deleteAdmin = await request(app, {
      method: 'DELETE',
      path: '/siapkerja',
      headers: authHeaders(admin.accessToken),
    });
    expect(deleteAdmin.status).toBe(403);

    const verifyAnonymous = await request(app, {
      method: 'POST',
      path: '/siapkerja/verify',
    });
    expect(verifyAnonymous.status).toBe(401);

    const deleteAnonymous = await request(app, {
      method: 'DELETE',
      path: '/siapkerja',
    });
    expect(deleteAnonymous.status).toBe(401);
    expect(upstream.login).not.toHaveBeenCalled();
  });
});
