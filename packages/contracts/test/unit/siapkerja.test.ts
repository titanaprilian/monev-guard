import { describe, expect, it } from 'vitest';
import {
  InvalidSiapkerjaCredentialsError,
  InvalidSiapkerjaInputError,
  SiapkerjaUpstreamError,
} from '../../src/siapkerja';

describe('Siapkerja contract errors', () => {
  it('keeps class names for HTTP error-code derivation', () => {
    expect(new InvalidSiapkerjaInputError('invalid').name).toBe(
      'InvalidSiapkerjaInputError'
    );
    expect(new InvalidSiapkerjaCredentialsError().name).toBe(
      'InvalidSiapkerjaCredentialsError'
    );
    expect(new SiapkerjaUpstreamError().name).toBe('SiapkerjaUpstreamError');
  });

  it('exposes safe default messages', () => {
    expect(new InvalidSiapkerjaCredentialsError().message).toBe(
      'invalid SiapKerja credentials'
    );
    expect(new SiapkerjaUpstreamError().message).toBe(
      'SiapKerja is unavailable, try again later'
    );
  });

  it('preserves an upstream cause on the upstream error', () => {
    const cause = new Error('timeout');
    const error = new SiapkerjaUpstreamError('upstream failed', { cause });

    expect(error.message).toBe('upstream failed');
    expect(error.cause).toBe(cause);
  });
});
