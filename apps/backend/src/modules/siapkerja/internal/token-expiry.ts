import type { MagangHubSession } from '@repo/contracts';

const FALLBACK_TOKEN_LIFETIME_MS = 5 * 60 * 60 * 1000;
const REUSE_SAFETY_BUFFER_MS = 30 * 60 * 1000;

function parseDate(value: string | null | undefined): Date | null {
  if (!value) {
    return null;
  }
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function decodeJwtExpiresAt(accessToken: string): Date | null {
  const payloadSegment = accessToken.split('.')[1];
  if (!payloadSegment) {
    return null;
  }
  try {
    const payload: unknown = JSON.parse(
      Buffer.from(payloadSegment, 'base64url').toString('utf8')
    );
    if (typeof payload !== 'object' || payload === null) {
      return null;
    }
    const exp = (payload as Record<string, unknown>).exp;
    const expSeconds =
      typeof exp === 'number'
        ? exp
        : typeof exp === 'string'
          ? Number(exp)
          : Number.NaN;
    if (!Number.isFinite(expSeconds) || expSeconds <= 0) {
      return null;
    }
    return new Date(expSeconds * 1000);
  } catch {
    return null;
  }
}

/**
 * Resolves a fresh Monev access token expiry in order: the upstream
 * session `expiresAt`, the JWT `exp` claim, then a 5-hour fallback
 * from the login time.
 */
export function resolveAccessTokenExpiresAt(
  session: MagangHubSession,
  loginAt: Date
): Date {
  return (
    parseDate(session.expiresAt) ??
    decodeJwtExpiresAt(session.accessToken) ??
    new Date(loginAt.getTime() + FALLBACK_TOKEN_LIFETIME_MS)
  );
}

/**
 * A cached token is reusable only while now is more than 30 minutes
 * before its expiry.
 */
export function isAccessTokenReusable(
  expiresAt: Date | null | undefined,
  now: Date
): boolean {
  if (!expiresAt) {
    return false;
  }
  return now.getTime() < expiresAt.getTime() - REUSE_SAFETY_BUFFER_MS;
}
