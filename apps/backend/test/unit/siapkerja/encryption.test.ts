import { describe, expect, it } from 'vitest';
import { createPasswordCipher } from '../../../src/modules/siapkerja/internal/encryption';

const SECRET = 'test-encryption-secret-at-least-32-chars';

describe('createPasswordCipher', () => {
  it('round-trips a password through AES-256-GCM encryption', () => {
    const cipher = createPasswordCipher(SECRET);

    const encrypted = cipher.encrypt('rahasiaku-123');

    expect(encrypted).not.toContain('rahasiaku-123');
    expect(cipher.decrypt(encrypted)).toBe('rahasiaku-123');
  });

  it('produces a different ciphertext for the same plaintext on every call', () => {
    const cipher = createPasswordCipher(SECRET);

    expect(cipher.encrypt('same-password')).not.toBe(
      cipher.encrypt('same-password')
    );
  });

  it('rejects ciphertext that was tampered with', () => {
    const cipher = createPasswordCipher(SECRET);
    const encrypted = cipher.encrypt('rahasiaku-123');
    const parts = encrypted.split(':');
    const payload = parts[parts.length - 1]!;
    const flipped = payload.startsWith('A')
      ? `B${payload.slice(1)}`
      : `A${payload.slice(1)}`;
    parts[parts.length - 1] = flipped;

    expect(() => cipher.decrypt(parts.join(':'))).toThrow();
  });

  it('rejects payloads encrypted with a different secret', () => {
    const encrypted = createPasswordCipher(SECRET).encrypt('rahasiaku-123');

    expect(() =>
      createPasswordCipher(`${SECRET}-different`).decrypt(encrypted)
    ).toThrow();
  });

  it('refuses to construct without a secret', () => {
    expect(() => createPasswordCipher('')).toThrow('ENCRYPTION_SECRET');
  });
});
