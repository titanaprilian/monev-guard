import { asc } from 'drizzle-orm';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import type { User, UsersService } from '@repo/contracts';
import { users } from '@repo/db';

export function createUsersServiceInternal<
  THKT extends PgQueryResultHKT,
  TSchema extends Record<string, unknown> = Record<string, unknown>,
>(db: PgDatabase<THKT, TSchema>): UsersService {
  return {
    async listUsers(): Promise<User[]> {
      const rows = await db
        .select({
          id: users.id,
          name: users.name,
          email: users.email,
          role: users.role,
          createdAt: users.createdAt,
        })
        .from(users)
        .orderBy(asc(users.createdAt));

      return rows.map((row) => ({
        id: row.id,
        name: row.name ?? undefined,
        email: row.email,
        role: row.role,
        createdAt: row.createdAt,
      }));
    },
  };
}
