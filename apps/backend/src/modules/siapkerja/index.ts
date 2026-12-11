import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import type { SiapkerjaService } from '@repo/contracts';
import {
  createSiapkerjaServiceInternal,
  type SiapkerjaMonevAccessProvider,
  type SiapkerjaServiceDeps,
} from './internal/siapkerja-service';

export type CreateSiapkerjaServiceDeps = SiapkerjaServiceDeps;
export type { SiapkerjaMonevAccessProvider } from './internal/siapkerja-service';

export function createSiapkerjaService<
  THKT extends PgQueryResultHKT,
  TSchema extends Record<string, unknown> = Record<string, unknown>,
>(
  db: PgDatabase<THKT, TSchema>,
  deps: CreateSiapkerjaServiceDeps
): SiapkerjaService & SiapkerjaMonevAccessProvider {
  return createSiapkerjaServiceInternal(db, deps);
}
