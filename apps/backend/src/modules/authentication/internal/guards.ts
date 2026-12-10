import { eq } from 'drizzle-orm';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import {
  ForbiddenError,
  UnauthorizedError,
  type User,
  type UserRole,
} from '@repo/contracts';
import { users } from '@repo/db';
import { errorResponse, type ResponseSetLike } from '../../../lib/response';
import { verifyJwt } from './jwt';

export interface AuthGuardContext {
  headers: Record<string, string | undefined>;
  set: ResponseSetLike;
}

export type AuthGuardResult =
  | { ok: true; user: User }
  | { ok: false; response: ReturnType<typeof errorResponse> };

export function extractBearerToken(
  headers: Record<string, string | undefined>,
  set: ResponseSetLike
): string | ReturnType<typeof errorResponse> {
  const authHeader = headers['authorization'];
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return errorResponse(
      set,
      401,
      new UnauthorizedError('missing or invalid authorization header')
    );
  }
  return authHeader.substring(7);
}

export async function requireAuth<
  THKT extends PgQueryResultHKT,
  TSchema extends Record<string, unknown> = Record<string, unknown>,
>(
  db: PgDatabase<THKT, TSchema>,
  ctx: AuthGuardContext
): Promise<AuthGuardResult> {
  const tokenOrError = extractBearerToken(ctx.headers, ctx.set);
  if (typeof tokenOrError !== 'string') {
    return { ok: false, response: tokenOrError };
  }

  let payload: ReturnType<typeof verifyJwt>;
  try {
    payload = verifyJwt(tokenOrError);
  } catch {
    return {
      ok: false,
      response: errorResponse(
        ctx.set,
        401,
        new UnauthorizedError('unauthorized')
      ),
    };
  }

  const [row] = await db.select().from(users).where(eq(users.id, payload.sub));

  if (!row) {
    return {
      ok: false,
      response: errorResponse(
        ctx.set,
        401,
        new UnauthorizedError('unauthorized')
      ),
    };
  }

  return {
    ok: true,
    user: {
      id: row.id,
      name: row.name ?? undefined,
      email: row.email,
      role: row.role,
      createdAt: row.createdAt,
    },
  };
}

export async function requireRole<
  THKT extends PgQueryResultHKT,
  TSchema extends Record<string, unknown> = Record<string, unknown>,
>(
  db: PgDatabase<THKT, TSchema>,
  allowedRoles: UserRole | readonly UserRole[],
  ctx: AuthGuardContext
): Promise<AuthGuardResult> {
  const authResult = await requireAuth(db, ctx);
  if (!authResult.ok) {
    return authResult;
  }

  const roles = Array.isArray(allowedRoles) ? allowedRoles : [allowedRoles];
  if (!roles.includes(authResult.user.role)) {
    return {
      ok: false,
      response: errorResponse(
        ctx.set,
        403,
        new ForbiddenError('insufficient permissions')
      ),
    };
  }

  return authResult;
}

export async function requireAdmin<
  THKT extends PgQueryResultHKT,
  TSchema extends Record<string, unknown> = Record<string, unknown>,
>(
  db: PgDatabase<THKT, TSchema>,
  ctx: AuthGuardContext
): Promise<AuthGuardResult> {
  return requireRole(db, 'admin', ctx);
}
