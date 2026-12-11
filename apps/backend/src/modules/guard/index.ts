import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import type { GuardService } from '@repo/contracts';
import { createGuardServiceInternal } from './internal/guard-service';

export function createGuardService<
  THKT extends PgQueryResultHKT,
  TSchema extends Record<string, unknown> = Record<string, unknown>,
>(db: PgDatabase<THKT, TSchema>): GuardService {
  return createGuardServiceInternal(db);
}
