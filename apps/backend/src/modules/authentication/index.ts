import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import type { AuthenticationService } from '@repo/contracts';
import { createAuthenticationServiceInternal } from './internal/authentication-service';

export { requireAuth, requireRole, requireAdmin } from './internal/guards';
export { hashPassword } from './internal/password';

export function createAuthenticationService<
  THKT extends PgQueryResultHKT,
  TSchema extends Record<string, unknown> = Record<string, unknown>,
>(db: PgDatabase<THKT, TSchema>): AuthenticationService {
  return createAuthenticationServiceInternal(db);
}
