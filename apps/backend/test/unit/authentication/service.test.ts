import { describe, expect, it } from 'vitest';
import {
  AccountLockedError,
  InvalidCredentialsError,
  UnauthorizedError,
  UserNotFoundError,
} from '@repo/contracts';
import { refreshTokens, users } from '@repo/db';
import { createAuthenticationServiceInternal } from '../../../src/modules/authentication/internal/authentication-service';
import { hashPassword } from '../../../src/modules/authentication/internal/password';
import {
  hashRefreshToken,
  verifyJwt,
} from '../../../src/modules/authentication/internal/jwt';

type DbTable = typeof users | typeof refreshTokens;

interface MockDbOptions {
  selectResponses?: unknown[][];
  insertError?: unknown;
  updateReturning?: unknown[];
}

function createMockDb(options: MockDbOptions = {}) {
  const selectQueue = [...(options.selectResponses ?? [])];
  const inserts: Array<{ table: DbTable; values: unknown }> = [];
  const updates: Array<{ table: DbTable; set: unknown }> = [];
  const deletes: Array<{ table: DbTable }> = [];

  const db = {
    select: () => ({
      from: (_table: DbTable) => ({
        where: async () => selectQueue.shift() ?? [],
      }),
    }),
    insert: (table: DbTable) => ({
      values: async (values: unknown) => {
        if (options.insertError && table === users) {
          throw options.insertError;
        }
        inserts.push({ table, values });
        return [];
      },
    }),
    update: (table: DbTable) => ({
      set: (values: unknown) => {
        updates.push({ table, set: values });
        return {
          where: () => {
            const result = Promise.resolve([]);
            return Object.assign(result, {
              returning: async () => options.updateReturning ?? [],
            });
          },
        };
      },
    }),
    delete: (table: DbTable) => ({
      where: async () => {
        deletes.push({ table });
        return [];
      },
    }),
  };

  return {
    db: db as unknown as Parameters<
      typeof createAuthenticationServiceInternal
    >[0],
    inserts,
    updates,
    deletes,
  };
}

describe('authentication service unit behavior', () => {
  it('verifies credentials, increments failed attempts, locks at 5, and resets on success', async () => {
    const passwordHash = await hashPassword('correct-pass');
    const baseUser = {
      id: 'user-1',
      email: 'alice@example.com',
      name: 'Alice',
      role: 'admin' as const,
      passwordHash,
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      failedAttempts: 0,
      lockedUntil: null,
      sessionsValidAfter: null,
    };

    // Missing user
    const missingMock = createMockDb({ selectResponses: [[]] });
    await expect(
      createAuthenticationServiceInternal(missingMock.db).verifyCredentials({
        email: 'alice@example.com',
        password: 'correct-pass',
      })
    ).rejects.toThrow(InvalidCredentialsError);

    // Locked user
    const lockedMock = createMockDb({
      selectResponses: [
        [{ ...baseUser, lockedUntil: new Date(Date.now() + 60_000) }],
      ],
    });
    await expect(
      createAuthenticationServiceInternal(lockedMock.db).verifyCredentials({
        email: 'alice@example.com',
        password: 'correct-pass',
      })
    ).rejects.toThrow(AccountLockedError);

    // Wrong password reaches 5 attempts -> sets lockedUntil
    const wrongMock = createMockDb({
      selectResponses: [[baseUser]],
      updateReturning: [{ ...baseUser, failedAttempts: 5 }],
    });
    await expect(
      createAuthenticationServiceInternal(wrongMock.db).verifyCredentials({
        email: 'alice@example.com',
        password: 'wrong-password',
      })
    ).rejects.toThrow(InvalidCredentialsError);
    expect(wrongMock.updates).toHaveLength(2);

    // Valid password resets previous failedAttempts
    const okMock = createMockDb({
      selectResponses: [[{ ...baseUser, failedAttempts: 2 }]],
    });
    const okResult = await createAuthenticationServiceInternal(
      okMock.db
    ).verifyCredentials({
      email: 'alice@example.com',
      password: 'correct-pass',
    });
    expect(okResult.user.id).toBe('user-1');
    expect(okResult.user.role).toBe('admin');
    expect(verifyJwt(okResult.accessToken).role).toBe('admin');
    expect(okMock.updates).toHaveLength(1);
    expect(okMock.inserts).toHaveLength(1);
  });

  it('fetches profile or throws UserNotFoundError', async () => {
    const foundMock = createMockDb({
      selectResponses: [
        [
          {
            id: 'user-1',
            email: 'alice@example.com',
            name: null,
            role: 'user' as const,
            createdAt: new Date('2026-01-01T00:00:00.000Z'),
          },
        ],
      ],
    });
    const profile = await createAuthenticationServiceInternal(
      foundMock.db
    ).getUserProfile('user-1');
    expect(profile.name).toBeUndefined();
    expect(profile.role).toBe('user');

    const missingMock = createMockDb({ selectResponses: [[]] });
    await expect(
      createAuthenticationServiceInternal(missingMock.db).getUserProfile(
        'missing'
      )
    ).rejects.toThrow(UserNotFoundError);
  });

  it('handles logout and logoutAll', async () => {
    const logoutMock = createMockDb({
      selectResponses: [[{ id: 'rt-1', revoked: false }]],
    });
    await createAuthenticationServiceInternal(logoutMock.db).logout('raw-tok');
    expect(logoutMock.updates).toHaveLength(1);

    const logoutAllMock = createMockDb();
    await createAuthenticationServiceInternal(logoutAllMock.db).logoutAll(
      'user-1'
    );
    expect(logoutAllMock.deletes).toHaveLength(1);
    expect(logoutAllMock.updates).toHaveLength(1);
  });

  it('rotates valid refresh tokens and rejects expired, revoked, or invalidated tokens', async () => {
    const validUser = {
      id: 'user-1',
      email: 'alice@example.com',
      name: 'Alice',
      role: 'user' as const,
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      lockedUntil: null,
      sessionsValidAfter: null,
    };
    const validToken = {
      id: 'rt-1',
      token: hashRefreshToken('raw-tok'),
      userId: 'user-1',
      expiresAt: new Date(Date.now() + 60_000),
      revoked: false,
      createdAt: new Date(),
    };

    // Valid rotation via object input
    const okMock = createMockDb({
      selectResponses: [[validToken], [validUser]],
    });
    const rotated = await createAuthenticationServiceInternal(
      okMock.db
    ).refresh({ refreshToken: 'raw-tok' });
    expect(rotated.user.id).toBe('user-1');
    expect(rotated.user.role).toBe('user');
    expect(verifyJwt(rotated.accessToken).role).toBe('user');
    expect(okMock.updates).toHaveLength(1);
    expect(okMock.inserts).toHaveLength(1);

    // Expired token
    const expiredMock = createMockDb({
      selectResponses: [
        [{ ...validToken, expiresAt: new Date(Date.now() - 1000) }],
      ],
    });
    await expect(
      createAuthenticationServiceInternal(expiredMock.db).refresh('raw-tok')
    ).rejects.toThrow(UnauthorizedError);

    // Revoked token triggers reuse revocation across user's tokens
    const reusedMock = createMockDb({
      selectResponses: [[{ ...validToken, revoked: true }], [validUser]],
    });
    await expect(
      createAuthenticationServiceInternal(reusedMock.db).refresh('raw-tok')
    ).rejects.toThrow(UnauthorizedError);
    expect(reusedMock.updates).toHaveLength(1);

    // Invalidated by sessionsValidAfter
    const invalidatedMock = createMockDb({
      selectResponses: [
        [{ ...validToken, createdAt: new Date('2026-01-01T00:00:00.000Z') }],
        [
          {
            ...validUser,
            sessionsValidAfter: new Date('2026-01-02T00:00:00.000Z'),
          },
        ],
      ],
    });
    await expect(
      createAuthenticationServiceInternal(invalidatedMock.db).refresh('raw-tok')
    ).rejects.toThrow(UnauthorizedError);
  });
});
