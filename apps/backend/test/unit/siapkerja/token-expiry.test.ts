import { describe, expect, it } from 'vitest';
import {
  isAccessTokenReusable,
  resolveAccessTokenExpiresAt,
} from '../../../src/modules/siapkerja/internal/token-expiry';

const LOGIN_AT = new Date('2026-01-01T00:00:00.000Z');
const FIVE_HOURS_MS = 5 * 60 * 60 * 1000;
const THIRTY_MINUTES_MS = 30 * 60 * 1000;

function b64url(value: unknown): string {
  return Buffer.from(JSON.stringify(value), 'utf8').toString('base64url');
}

function jwtWithExp(expSeconds: number): string {
  return `${b64url({ alg: 'none', typ: 'JWT' })}.${b64url({ sub: 'user-1', exp: expSeconds })}.sig`;
}

describe('resolveAccessTokenExpiresAt', () => {
  it('prefers the upstream expiresAt over the JWT exp claim', () => {
    const jwtExp = Math.floor(
      new Date('2030-01-01T00:00:00.000Z').getTime() / 1000
    );
    const result = resolveAccessTokenExpiresAt(
      {
        accessToken: jwtWithExp(jwtExp),
        expiresAt: '2031-06-15T12:00:00.000Z',
      },
      LOGIN_AT
    );
    expect(result.toISOString()).toBe('2031-06-15T12:00:00.000Z');
  });

  it('falls back to the JWT exp claim when expiresAt is absent', () => {
    const expMs = new Date('2030-01-01T00:00:00.000Z').getTime();
    const result = resolveAccessTokenExpiresAt(
      { accessToken: jwtWithExp(expMs / 1000) },
      LOGIN_AT
    );
    expect(result.getTime()).toBe(expMs);
  });

  it('falls back to the JWT exp claim when expiresAt is null or unparseable', () => {
    const expMs = new Date('2030-01-01T00:00:00.000Z').getTime();
    const token = jwtWithExp(expMs / 1000);
    expect(
      resolveAccessTokenExpiresAt(
        { accessToken: token, expiresAt: null },
        LOGIN_AT
      ).getTime()
    ).toBe(expMs);
    expect(
      resolveAccessTokenExpiresAt(
        { accessToken: token, expiresAt: 'not-a-date' },
        LOGIN_AT
      ).getTime()
    ).toBe(expMs);
  });

  it('falls back to 5 hours from login for opaque tokens without expiresAt', () => {
    const result = resolveAccessTokenExpiresAt(
      { accessToken: 'opaque-token-value' },
      LOGIN_AT
    );
    expect(result.getTime()).toBe(LOGIN_AT.getTime() + FIVE_HOURS_MS);
  });

  it('falls back to 5 hours from login for malformed JWTs', () => {
    for (const token of ['a.b.c', 'only-one-segment', '..', '']) {
      const result = resolveAccessTokenExpiresAt(
        { accessToken: token },
        LOGIN_AT
      );
      expect(result.getTime()).toBe(LOGIN_AT.getTime() + FIVE_HOURS_MS);
    }
  });

  it('falls back to 5 hours when the JWT payload has no numeric exp', () => {
    const token = `${b64url({ alg: 'none' })}.${b64url({ sub: 'user-1' })}.sig`;
    const result = resolveAccessTokenExpiresAt(
      { accessToken: token },
      LOGIN_AT
    );
    expect(result.getTime()).toBe(LOGIN_AT.getTime() + FIVE_HOURS_MS);
  });
});

describe('isAccessTokenReusable', () => {
  it('is reusable when now is more than 30 minutes before expiry', () => {
    const expiresAt = new Date(LOGIN_AT.getTime() + THIRTY_MINUTES_MS + 1);
    expect(isAccessTokenReusable(expiresAt, LOGIN_AT)).toBe(true);
  });

  it('is not reusable exactly 30 minutes before expiry', () => {
    const expiresAt = new Date(LOGIN_AT.getTime() + THIRTY_MINUTES_MS);
    expect(isAccessTokenReusable(expiresAt, LOGIN_AT)).toBe(false);
  });

  it('is not reusable within 30 minutes of expiry or after expiry', () => {
    expect(
      isAccessTokenReusable(
        new Date(LOGIN_AT.getTime() + THIRTY_MINUTES_MS - 1),
        LOGIN_AT
      )
    ).toBe(false);
    expect(
      isAccessTokenReusable(new Date(LOGIN_AT.getTime() - 1), LOGIN_AT)
    ).toBe(false);
  });

  it('is not reusable without an expiry', () => {
    expect(isAccessTokenReusable(null, LOGIN_AT)).toBe(false);
    expect(isAccessTokenReusable(undefined, LOGIN_AT)).toBe(false);
  });
});
