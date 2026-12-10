import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import type { LogRotationService } from '@repo/contracts';
import { createLogRotationServiceInternal } from './internal/log-rotation-service';

export function createLogRotationService<
  THKT extends PgQueryResultHKT,
  TSchema extends Record<string, unknown> = Record<string, unknown>,
>(db: PgDatabase<THKT, TSchema>): LogRotationService {
  return createLogRotationServiceInternal(db);
}
