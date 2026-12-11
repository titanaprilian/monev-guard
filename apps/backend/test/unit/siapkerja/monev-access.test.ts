import { describe, expect, it, vi } from 'vitest';
import type { MagangHubClient, MagangHubProfile } from '@repo/contracts';
import type { DbClient, SiapkerjaAccountRow } from '@repo/db';
import { createSiapkerjaService } from '../../../src/modules/siapkerja';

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

function createDb() {
  let row: SiapkerjaAccountRow | null = null;
  const where = vi.fn().mockImplementation(async () => (row ? [row] : []));
  const from = vi.fn().mockReturnValue({ where });
  const select = vi.fn().mockReturnValue({ from });
  const returning = vi.fn().mockImplementation(async () => (row ? [row] : []));
  const onConflictDoUpdate = vi.fn().mockImplementation(({ set }) => {
    row = { ...row, ...set } as SiapkerjaAccountRow;
    return { returning };
  });
  const values = vi.fn().mockImplementation((value) => {
    row = value as SiapkerjaAccountRow;
    return { onConflictDoUpdate };
  });
  const insert = vi.fn().mockReturnValue({ values });
  return {
    db: { select, insert } as unknown as DbClient,
    getRow: () => row,
  };
}

function createMagangHub() {
  const login = vi
    .fn()
    .mockResolvedValue({ accessToken: 'ephemeral-access-token' });
  const getProfile = vi.fn().mockResolvedValue(PROFILE);
  return {
    client: { login, getProfile } as unknown as Pick<
      MagangHubClient,
      'login' | 'getProfile'
    >,
    login,
  };
}

describe('SiapKerja Monev access', () => {
  it('decrypts linked credentials only for the callback and returns no secrets in connection status', async () => {
    const { db, getRow } = createDb();
    const { client, login } = createMagangHub();
    const service = createSiapkerjaService(db, {
      magangHub: client,
      encryptionSecret: 'test-secret-with-enough-entropy',
    });

    const status = await service.connect('user-1', {
      username: 'ani@example.com',
      password: 'private-password',
    });
    const row = getRow();

    expect(row?.encryptedPassword).not.toBe('private-password');
    expect(status).not.toHaveProperty('password');
    expect(status).not.toHaveProperty('encryptedPassword');

    const context = await service.withMonevAccess(
      'user-1',
      async (access) => access
    );

    expect(context).toEqual({
      kind: 'ready',
      accessToken: 'ephemeral-access-token',
      participantId: 'participant-42',
    });
    expect(login).toHaveBeenLastCalledWith({
      email: 'ani@example.com',
      password: 'private-password',
    });
  });
});
