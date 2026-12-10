import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import {
  hashPassword,
  verifyPassword,
} from '../../../src/modules/authentication/internal/password';

describe('password hashing (scryptSync polyfill)', () => {
  it('produces salted scrypt hashes that differ for identical plaintexts', async () => {
    const hashA = await hashPassword('CorrectHorseBatteryStaple!');
    const hashB = await hashPassword('CorrectHorseBatteryStaple!');

    expect(hashA).toMatch(/^scrypt\$[0-9a-f]+\$[0-9a-f]{64}$/);
    expect(hashB).toMatch(/^scrypt\$[0-9a-f]+\$[0-9a-f]{64}$/);
    expect(hashA).not.toBe(hashB);
    expect(hashA).not.toContain('CorrectHorseBatteryStaple!');
  });

  it('verifies matching password and rejects wrong or malformed hashes', async () => {
    const hash = await hashPassword('secret-password');

    await expect(verifyPassword('secret-password', hash)).resolves.toBe(true);
    await expect(verifyPassword('wrong-password', hash)).resolves.toBe(false);
    await expect(
      verifyPassword('secret-password', '$argon2id$not-scrypt')
    ).resolves.toBe(false);
    await expect(verifyPassword('secret-password', 'scrypt$bad')).resolves.toBe(
      false
    );
    await expect(
      verifyPassword('secret-password', `scrypt$salt$${'z'.repeat(64)}`)
    ).resolves.toBe(false);
  });

  it('satisfies hash/verify round-trip and non-match properties', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.string({ minLength: 1, maxLength: 72 }),
        fc.string({ minLength: 1, maxLength: 72 }),
        async (password, other) => {
          const hash = await hashPassword(password);
          expect(await verifyPassword(password, hash)).toBe(true);
          if (other !== password) {
            expect(await verifyPassword(other, hash)).toBe(false);
          }
        }
      ),
      { numRuns: 20 }
    );
  });
});
