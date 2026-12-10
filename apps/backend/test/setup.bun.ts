import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';

const SCRYPT_PREFIX = 'scrypt$';
const SCRYPT_KEYLEN = 32;
const SCRYPT_OPTIONS = { N: 1024, r: 8, p: 1 } as const;

/**
 * Vitest runs under Node, where `Bun` is undefined. The auth service relies on
 * `Bun.password` for hashing/verification, so provide a real cryptographic
 * `node:crypto` `scryptSync` polyfill for both unit and integration tests.
 *
 * Defining `globalThis.Bun` also flips Elysia's `isBun` detection (`typeof Bun
 * !== "undefined"`), which then reads `Bun.env` at construction time. The
 * polyfill therefore also exposes the other Bun globals Elysia touches so the
 * Elysia instance can be constructed and serve requests under Node.
 */
if (typeof (globalThis as Record<string, unknown>).Bun === 'undefined') {
  (globalThis as Record<string, unknown>).Bun = {
    env: process.env,
    gc: () => {},
    semver: { satisfies: () => false },
    version: 'test',
    file: (path: string) => new File([''], path),
    password: {
      hash: async (plaintext: string) => {
        const salt = randomBytes(16).toString('hex');
        const derived = scryptSync(
          plaintext,
          salt,
          SCRYPT_KEYLEN,
          SCRYPT_OPTIONS
        ).toString('hex');
        return `${SCRYPT_PREFIX}${salt}$${derived}`;
      },
      verify: async (plaintext: string, hash: string) => {
        if (!hash.startsWith(SCRYPT_PREFIX)) {
          return false;
        }
        const rest = hash.slice(SCRYPT_PREFIX.length);
        const separatorIndex = rest.indexOf('$');
        if (separatorIndex <= 0) {
          return false;
        }
        const salt = rest.slice(0, separatorIndex);
        const storedHex = rest.slice(separatorIndex + 1);
        if (storedHex.length !== SCRYPT_KEYLEN * 2) {
          return false;
        }
        const storedBuf = Buffer.from(storedHex, 'hex');
        if (storedBuf.length !== SCRYPT_KEYLEN) {
          return false;
        }
        const derivedBuf = scryptSync(
          plaintext,
          salt,
          SCRYPT_KEYLEN,
          SCRYPT_OPTIONS
        );
        return timingSafeEqual(storedBuf, derivedBuf);
      },
    },
  };
}
