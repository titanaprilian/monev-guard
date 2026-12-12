import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { clockInLogs, refreshTokens, users } from '@repo/db';
import { db } from '../../utils/db';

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

describe('PostgreSQL CHECK constraints', () => {
  it('allows users with failed_attempts >= 0 and rejects negative failed_attempts', async () => {
    const now = new Date('2026-01-01T00:00:00.000Z');

    await expect(
      db.insert(users).values({
        id: 'user-valid-0',
        name: 'Valid User',
        email: 'valid-0@example.com',
        passwordHash: 'hash',
        createdAt: now,
        failedAttempts: 0,
      })
    ).resolves.toBeDefined();

    let insertError: unknown;
    try {
      await db.insert(users).values({
        id: 'user-invalid-neg',
        name: 'Invalid User',
        email: 'invalid-neg@example.com',
        passwordHash: 'hash',
        createdAt: now,
        failedAttempts: -1,
      });
    } catch (error) {
      insertError = error;
    }
    expect(insertError).toBeDefined();
    expect(getPgErrorCode(insertError)).toBe('23514');

    let updateError: unknown;
    try {
      await db
        .update(users)
        .set({ failedAttempts: -2 })
        .where(eq(users.id, 'user-valid-0'));
    } catch (error) {
      updateError = error;
    }
    expect(updateError).toBeDefined();
    expect(getPgErrorCode(updateError)).toBe('23514');
  });

  it('allows users with valid roles and rejects invalid role values', async () => {
    const now = new Date('2026-01-01T00:00:00.000Z');

    await expect(
      db.insert(users).values({
        id: 'user-role-admin',
        name: 'Admin User',
        email: 'role-admin@example.com',
        passwordHash: 'hash',
        role: 'admin',
        createdAt: now,
      })
    ).resolves.toBeDefined();

    let invalidRoleError: unknown;
    try {
      await db.insert(users).values({
        id: 'user-role-invalid',
        name: 'Bad Role',
        email: 'bad-role@example.com',
        passwordHash: 'hash',
        role: 'superadmin' as 'admin',
        createdAt: now,
      });
    } catch (error) {
      invalidRoleError = error;
    }
    expect(invalidRoleError).toBeDefined();
    expect(getPgErrorCode(invalidRoleError)).toBe('23514');
  });

  it('allows auto clock-in logs and rejects unknown modes', async () => {
    const now = new Date('2026-01-01T00:00:00.000Z');
    await db.insert(users).values({
      id: 'user-clock-in-mode',
      name: 'Clock In Owner',
      email: 'clock-in-mode@example.com',
      passwordHash: 'hash',
      createdAt: now,
    });

    await expect(
      db.insert(clockInLogs).values({
        id: 'log-auto',
        userId: 'user-clock-in-mode',
        date: '2026-01-01',
        mode: 'auto',
        outcome: 'succeeded',
        reason: null,
        createdAt: now,
      })
    ).resolves.toBeDefined();

    let insertError: unknown;
    try {
      await db.insert(clockInLogs).values({
        id: 'log-bogus',
        userId: 'user-clock-in-mode',
        date: '2026-01-01',
        mode: 'bogus',
        outcome: 'succeeded',
        reason: null,
        createdAt: now,
      });
    } catch (error) {
      insertError = error;
    }
    expect(insertError).toBeDefined();
    expect(getPgErrorCode(insertError)).toBe('23514');
  });

  it('allows refresh_tokens with expires_at > created_at and rejects expires_at <= created_at', async () => {
    const createdAt = new Date('2026-01-01T00:00:00.000Z');
    const later = new Date('2026-01-02T00:00:00.000Z');
    const earlier = new Date('2025-12-31T00:00:00.000Z');

    await db.insert(users).values({
      id: 'user-token-owner',
      name: 'Token Owner',
      email: 'token-owner@example.com',
      passwordHash: 'hash',
      createdAt,
    });

    await expect(
      db.insert(refreshTokens).values({
        id: 'rt-valid',
        token: 'tok-valid',
        userId: 'user-token-owner',
        expiresAt: later,
        createdAt,
      })
    ).resolves.toBeDefined();

    for (const badExpiresAt of [createdAt, earlier]) {
      let insertError: unknown;
      try {
        await db.insert(refreshTokens).values({
          id: `rt-invalid-${badExpiresAt.getTime()}`,
          token: `tok-invalid-${badExpiresAt.getTime()}`,
          userId: 'user-token-owner',
          expiresAt: badExpiresAt,
          createdAt,
        });
      } catch (error) {
        insertError = error;
      }
      expect(insertError).toBeDefined();
      expect(getPgErrorCode(insertError)).toBe('23514');
    }
  });
});
