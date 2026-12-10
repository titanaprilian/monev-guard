import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import {
  AccountLockedError,
  EmailAlreadyRegisteredError,
  InvalidCredentialsError,
  InvalidRegistrationInputError,
  UnauthorizedError,
  UserNotFoundError,
} from '@repo/contracts';
import { refreshTokens, users } from '@repo/db';
import { createAuthenticationServiceInternal } from '../../../src/modules/authentication/internal/authentication-service';
import { hashPassword } from '../../../src/modules/authentication/internal/password';
import { hashRefreshToken } from '../../../src/modules/authentication/internal/jwt';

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

describe('authentication service property-based validation', () => {
  it('rejects whitespace-only names, invalid emails, and short passwords', async () => {
    const { db } = createMockDb();
    const service = createAuthenticationServiceInternal(db);

    await fc.assert(
      fc.asyncProperty(
        fc.constantFrom('', ' ', '   ', '\t\n'),
        fc.emailAddress(),
        fc.string({ minLength: 8, maxLength: 20 }),
        async (name, email, password) => {
          await expect(
            service.register({ name, email, password })
          ).rejects.toThrow(InvalidRegistrationInputError);
        }
      ),
      { numRuns: 10 }
    );

    await fc.assert(
      fc.asyncProperty(
        fc
          .string({ minLength: 1, maxLength: 20 })
          .filter((s) => s.trim() !== ''),
        fc.string().filter((s) => !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(s.trim())),
        fc.string({ minLength: 8, maxLength: 20 }),
        async (name, badEmail, password) => {
          await expect(
            service.register({ name, email: badEmail, password })
          ).rejects.toThrow(InvalidRegistrationInputError);
        }
      ),
      { numRuns: 15 }
    );

    await fc.assert(
      fc.asyncProperty(
        fc
          .string({ minLength: 1, maxLength: 20 })
          .filter((s) => s.trim() !== ''),
        fc.emailAddress(),
        fc.string({ minLength: 0, maxLength: 7 }),
        async (name, email, shortPassword) => {
          await expect(
            service.register({ name, email, password: shortPassword })
          ).rejects.toThrow(InvalidRegistrationInputError);
        }
      ),
      { numRuns: 15 }
    );
  });

  it('normalizes email casing/whitespace and hashes password on valid registration', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.emailAddress(),
        fc.string({ minLength: 8, maxLength: 32 }),
        async (email, password) => {
          const { db, inserts } = createMockDb({ selectResponses: [[]] });
          const service = createAuthenticationServiceInternal(db);

          const result = await service.register({
            name: '  Alice  ',
            email: `  ${email.toUpperCase()}  `,
            password,
          });

          expect(result.user.email).toBe(email.trim().toLowerCase());
          expect(result.user.name).toBe('Alice');
          expect(result.accessToken).toBe(result.tokens.accessToken);
          expect(result.refreshToken).toBe(result.tokens.refreshToken);
          expect(inserts).toHaveLength(2);
          const insertedUser = inserts[0]!.values as { passwordHash: string };
          expect(insertedUser.passwordHash).toMatch(/^scrypt\$/);
          expect(insertedUser.passwordHash).not.toContain(password);
        }
      ),
      { numRuns: 10 }
    );
  });
});

describe('authentication service unit behavior', () => {
  it('throws EmailAlreadyRegisteredError when email exists or unique constraint triggers', async () => {
    const existingMock = createMockDb({
      selectResponses: [[{ id: 'u1', email: 'a@b.com' }]],
    });
    const service1 = createAuthenticationServiceInternal(existingMock.db);
    await expect(
      service1.register({
        name: 'A',
        email: 'a@b.com',
        password: 'password123',
      })
    ).rejects.toThrow(EmailAlreadyRegisteredError);

    const uniqueErrMock = createMockDb({
      selectResponses: [[]],
      insertError: { code: '23505' },
    });
    const service2 = createAuthenticationServiceInternal(uniqueErrMock.db);
    await expect(
      service2.register({
        name: 'A',
        email: 'a@b.com',
        password: 'password123',
      })
    ).rejects.toThrow(EmailAlreadyRegisteredError);
  });

  it('verifies credentials, increments failed attempts, locks at 5, and resets on success', async () => {
    const passwordHash = await hashPassword('correct-pass');
    const baseUser = {
      id: 'user-1',
      email: 'alice@example.com',
      name: 'Alice',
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
            createdAt: new Date('2026-01-01T00:00:00.000Z'),
          },
        ],
      ],
    });
    const profile = await createAuthenticationServiceInternal(
      foundMock.db
    ).getUserProfile('user-1');
    expect(profile.name).toBeUndefined();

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
