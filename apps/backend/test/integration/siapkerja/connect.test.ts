import { describe, expect, it, vi } from 'vitest';
import { eq } from 'drizzle-orm';
import {
  MagangHubTimeoutError,
  MagangHubUnauthorizedError,
  type MagangHubProfile,
} from '@repo/contracts';
import { refreshTokens, siapkerjaAccounts, users } from '@repo/db';
import { createSiapkerjaService } from '@/modules/siapkerja';
import { authHeaders, registerUser } from '../../utils/auth';
import { buildApp, request } from '../../utils/app';
import { db } from '../../utils/db';

const SECRET = process.env.ENCRYPTION_SECRET ?? 'test-only-encryption-secret';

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

function makeUpstream() {
  return {
    login: vi.fn().mockResolvedValue({ accessToken: 'upstream-token' }),
    getProfile: vi.fn().mockResolvedValue(PROFILE),
  };
}

async function buildSiapkerjaApp(upstream: ReturnType<typeof makeUpstream>) {
  const siapkerja = createSiapkerjaService(db, {
    magangHub: upstream,
    encryptionSecret: SECRET,
  });
  return buildApp({ siapkerja });
}

describe('SiapKerja connection integration', () => {
  it('verifies credentials live, encrypts the password, and returns the synced profile', async () => {
    const upstream = makeUpstream();
    const app = await buildSiapkerjaApp(upstream);
    const auth = await registerUser(app);

    const res = await request(app, {
      method: 'POST',
      path: '/siapkerja/connection',
      headers: authHeaders(auth.accessToken),
      body: { username: 'ani@example.com', password: 'rahasiaku-123' },
    });

    expect(res.status).toBe(200);
    expect(upstream.login).toHaveBeenCalledWith({
      email: 'ani@example.com',
      password: 'rahasiaku-123',
    });
    expect(upstream.getProfile).toHaveBeenCalledWith('upstream-token');

    const raw = JSON.stringify(res.body);
    expect(raw).not.toContain('rahasiaku-123');
    expect(raw).not.toContain('encryptedPassword');
    expect(raw).not.toContain('v1:');
    expect(res.body).toMatchObject({
      data: {
        connected: true,
        siapkerjaUsername: 'ani@example.com',
        profile: {
          fullname: 'Ani Lestari',
          mitra: 'PT Maju',
          position: 'Frontend Developer',
          participantId: 'participant-42',
          startDate: '2026-01-05',
          endDate: '2026-06-05',
          companyAddress: 'Jl. Jenderal Sudirman 1, Jakarta',
        },
      },
    });

    const [row] = await db
      .select()
      .from(siapkerjaAccounts)
      .where(eq(siapkerjaAccounts.userId, auth.user.id));

    expect(row).toBeDefined();
    expect(row!.encryptedPassword).not.toBe('rahasiaku-123');
    expect(row!.encryptedPassword).not.toContain('rahasiaku-123');
    expect(row!.encryptedPassword).toMatch(/^v1:/);
    expect(row!.siapkerjaUsername).toBe('ani@example.com');
  });

  it('rejects invalid upstream credentials without persisting a row', async () => {
    const upstream = makeUpstream();
    upstream.login.mockRejectedValueOnce(new MagangHubUnauthorizedError());
    const app = await buildSiapkerjaApp(upstream);
    const auth = await registerUser(app);

    const res = await request(app, {
      method: 'POST',
      path: '/siapkerja/connection',
      headers: authHeaders(auth.accessToken),
      body: { username: 'ani@example.com', password: 'wrong-password' },
    });

    expect(res.status).toBe(401);
    expect(res.body).toMatchObject({
      error: { code: 'INVALID_SIAPKERJA_CREDENTIALS' },
    });

    const rows = await db.select().from(siapkerjaAccounts);
    expect(rows).toHaveLength(0);
  });

  it('maps upstream outages to 502 without persisting a row', async () => {
    const upstream = makeUpstream();
    upstream.login.mockRejectedValueOnce(new MagangHubTimeoutError());
    const app = await buildSiapkerjaApp(upstream);
    const auth = await registerUser(app);

    const res = await request(app, {
      method: 'POST',
      path: '/siapkerja/connection',
      headers: authHeaders(auth.accessToken),
      body: { username: 'ani@example.com', password: 'rahasiaku-123' },
    });

    expect(res.status).toBe(502);
    expect(res.body).toMatchObject({
      error: { code: 'SIAPKERJA_UPSTREAM' },
    });
    expect(await db.select().from(siapkerjaAccounts)).toHaveLength(0);
  });

  it('returns disconnected before connecting and connected status after', async () => {
    const upstream = makeUpstream();
    const app = await buildSiapkerjaApp(upstream);
    const auth = await registerUser(app);

    const before = await request(app, {
      path: '/siapkerja/connection',
      headers: authHeaders(auth.accessToken),
    });
    expect(before.status).toBe(200);
    expect(before.body).toEqual({ data: { connected: false } });

    await request(app, {
      method: 'POST',
      path: '/siapkerja/connection',
      headers: authHeaders(auth.accessToken),
      body: { username: 'ani@example.com', password: 'rahasiaku-123' },
    });

    const after = await request(app, {
      path: '/siapkerja/connection',
      headers: authHeaders(auth.accessToken),
    });
    expect(after.status).toBe(200);
    expect(after.body).toMatchObject({
      data: {
        connected: true,
        siapkerjaUsername: 'ani@example.com',
        profile: { fullname: 'Ani Lestari', mitra: 'PT Maju' },
      },
    });
  });

  it('re-connecting updates the single row instead of inserting a duplicate', async () => {
    const upstream = makeUpstream();
    const app = await buildSiapkerjaApp(upstream);
    const auth = await registerUser(app);

    await request(app, {
      method: 'POST',
      path: '/siapkerja/connection',
      headers: authHeaders(auth.accessToken),
      body: { username: 'ani@example.com', password: 'rahasiaku-123' },
    });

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
      method: 'PUT',
      path: '/siapkerja/connection',
      headers: authHeaders(auth.accessToken),
      body: { username: 'ani@example.com', password: 'rahasiaku-456' },
    });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ data: { profile: { mitra: 'PT Baru' } } });

    const rows = await db.select().from(siapkerjaAccounts);
    expect(rows).toHaveLength(1);
    expect(rows[0]!.mitra).toBe('PT Baru');
    expect(rows[0]!.encryptedPassword).not.toContain('rahasiaku-456');
    expect(rows[0]!.encryptedPassword).toMatch(/^v1:/);
  });

  it('denies admins and unauthenticated callers', async () => {
    const upstream = makeUpstream();
    const app = await buildSiapkerjaApp(upstream);
    const admin = await registerUser(app, { role: 'admin' });

    const adminRes = await request(app, {
      path: '/siapkerja/connection',
      headers: authHeaders(admin.accessToken),
    });
    expect(adminRes.status).toBe(403);

    const anonymousRes = await request(app, {
      path: '/siapkerja/connection',
    });
    expect(anonymousRes.status).toBe(401);
    expect(upstream.login).not.toHaveBeenCalled();
  });

  it('deletes the connection when the owning user is deleted', async () => {
    const upstream = makeUpstream();
    const app = await buildSiapkerjaApp(upstream);
    const auth = await registerUser(app);

    await request(app, {
      method: 'POST',
      path: '/siapkerja/connection',
      headers: authHeaders(auth.accessToken),
      body: { username: 'ani@example.com', password: 'rahasiaku-123' },
    });
    expect(await db.select().from(siapkerjaAccounts)).toHaveLength(1);

    await db
      .delete(refreshTokens)
      .where(eq(refreshTokens.userId, auth.user.id));
    await db.delete(users).where(eq(users.id, auth.user.id));

    expect(await db.select().from(siapkerjaAccounts)).toHaveLength(0);
  });
});
