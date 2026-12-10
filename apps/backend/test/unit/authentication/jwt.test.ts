import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import {
  hashRefreshToken,
  signJwt,
  verifyJwt,
} from '../../../src/modules/authentication/internal/jwt';

describe('jwt helpers', () => {
  it('signs and verifies JWT payloads round-trip', () => {
    fc.assert(
      fc.property(
        fc.uuid(),
        fc.emailAddress(),
        fc.string({ minLength: 1, maxLength: 40 }),
        fc.constantFrom<'admin' | 'user'>('admin', 'user'),
        (sub, email, name, role) => {
          const token = signJwt({ sub, email, name, role }, 300);
          const decoded = verifyJwt(token);

          expect(decoded.sub).toBe(sub);
          expect(decoded.email).toBe(email);
          expect(decoded.name).toBe(name);
          expect(decoded.role).toBe(role);
          expect(typeof decoded.exp).toBe('number');
        }
      ),
      { numRuns: 30 }
    );
  });

  it('rejects malformed, tampered, and expired tokens', () => {
    expect(() => verifyJwt('not-a-jwt')).toThrow('Invalid token format');
    expect(() => verifyJwt('a..c')).toThrow('Invalid token format');

    const token = signJwt({ sub: 'user-1' }, 60);
    const parts = token.split('.');
    const badSig = `${parts[0]}.${parts[1]}.tampered-signature`;
    expect(() => verifyJwt(badSig)).toThrow('Invalid signature');

    const expired = signJwt({ sub: 'user-1' }, -10);
    expect(() => verifyJwt(expired)).toThrow('Token expired');
  });

  it('hashes refresh tokens deterministically as 64-char sha256 hex', () => {
    fc.assert(
      fc.property(
        fc.string({ minLength: 1 }),
        fc.string({ minLength: 1 }),
        (a, b) => {
          const hashA1 = hashRefreshToken(a);
          const hashA2 = hashRefreshToken(a);
          expect(hashA1).toBe(hashA2);
          expect(hashA1).toMatch(/^[0-9a-f]{64}$/);
          if (a !== b) {
            expect(hashA1).not.toBe(hashRefreshToken(b));
          }
        }
      ),
      { numRuns: 30 }
    );
  });
});
