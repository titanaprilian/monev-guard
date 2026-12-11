import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
} from 'node:crypto';

const IV_LENGTH = 12;
const ALGORITHM = 'aes-256-gcm';
const VERSION = 'v1';

export interface PasswordCipher {
  encrypt(plaintext: string): string;
  decrypt(payload: string): string;
}

function deriveKey(secret: string): Buffer {
  if (!secret.trim()) {
    throw new Error('ENCRYPTION_SECRET is required');
  }
  return createHash('sha256').update(secret, 'utf8').digest();
}

/**
 * AES-256-GCM password cipher. The 32-byte key is derived from
 * `ENCRYPTION_SECRET`; every payload carries its own random IV and auth tag.
 * Payload format: `v1:<iv>:<tag>:<ciphertext>` (base64).
 */
export function createPasswordCipher(secret: string): PasswordCipher {
  const key = deriveKey(secret);

  return {
    encrypt(plaintext: string): string {
      const iv = randomBytes(IV_LENGTH);
      const cipher = createCipheriv(ALGORITHM, key, iv);
      const ciphertext = Buffer.concat([
        cipher.update(plaintext, 'utf8'),
        cipher.final(),
      ]);
      const tag = cipher.getAuthTag();

      return [
        VERSION,
        iv.toString('base64'),
        tag.toString('base64'),
        ciphertext.toString('base64'),
      ].join(':');
    },

    decrypt(payload: string): string {
      const [version, ivB64, tagB64, ciphertextB64] = payload.split(':');
      if (
        version !== VERSION ||
        !ivB64 ||
        !tagB64 ||
        ciphertextB64 === undefined
      ) {
        throw new Error('invalid encrypted password payload');
      }

      const decipher = createDecipheriv(
        ALGORITHM,
        key,
        Buffer.from(ivB64, 'base64')
      );
      decipher.setAuthTag(Buffer.from(tagB64, 'base64'));

      return Buffer.concat([
        decipher.update(Buffer.from(ciphertextB64, 'base64')),
        decipher.final(),
      ]).toString('utf8');
    },
  };
}
