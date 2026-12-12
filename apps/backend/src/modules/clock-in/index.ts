import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import type { AutoClockInRunner, ClockInService } from '@repo/contracts';
import { createClockInServiceInternal } from './internal/clock-in-service';
import type { ClockInServiceDeps } from './internal/clock-in-service';

export type { ClockInServiceDeps } from './internal/clock-in-service';

export function createClockInService<
  THKT extends PgQueryResultHKT,
  TSchema extends Record<string, unknown> = Record<string, unknown>,
>(
  db: PgDatabase<THKT, TSchema>,
  deps: ClockInServiceDeps
): ClockInService & AutoClockInRunner {
  return createClockInServiceInternal(db, deps);
}
