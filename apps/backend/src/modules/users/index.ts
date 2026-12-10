import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import type { UsersService } from '@repo/contracts';
import { createUsersServiceInternal } from './internal/users-service';

export function createUsersService<
  THKT extends PgQueryResultHKT,
  TSchema extends Record<string, unknown> = Record<string, unknown>,
>(db: PgDatabase<THKT, TSchema>): UsersService {
  return createUsersServiceInternal(db);
}
