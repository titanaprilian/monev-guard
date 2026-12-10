import { randomUUID } from 'node:crypto';
import { asc, eq } from 'drizzle-orm';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import {
  EmailAlreadyExistsError,
  InvalidUserInputError,
  type CreateUserInput,
  type User,
  type UserRole,
  type UsersService,
} from '@repo/contracts';
import { users } from '@repo/db';
import { hashPassword } from '../../authentication';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_PASSWORD_LENGTH = 8;

function parseCreateUserInput(input: CreateUserInput): {
  name: string;
  email: string;
  password: string;
  role: UserRole;
} {
  const name = typeof input.name === 'string' ? input.name.trim() : '';
  if (!name) {
    throw new InvalidUserInputError('name is required');
  }

  const email =
    typeof input.email === 'string' ? input.email.trim().toLowerCase() : '';
  if (!email || !EMAIL_PATTERN.test(email)) {
    throw new InvalidUserInputError('valid email is required');
  }

  const password = typeof input.password === 'string' ? input.password : '';
  if (password.length < MIN_PASSWORD_LENGTH) {
    throw new InvalidUserInputError(
      `password must be at least ${MIN_PASSWORD_LENGTH} characters`
    );
  }

  const role = input.role ?? 'user';
  if (role !== 'admin' && role !== 'user') {
    throw new InvalidUserInputError('role must be admin or user');
  }

  return { name, email, password, role };
}

function isUniqueViolation(err: unknown): boolean {
  return (
    typeof err === 'object' &&
    err !== null &&
    'code' in err &&
    (err as { code?: string }).code === '23505'
  );
}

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

    async createUser(input: CreateUserInput): Promise<User> {
      const parsed = parseCreateUserInput(input);

      const existing = await db
        .select({ id: users.id })
        .from(users)
        .where(eq(users.email, parsed.email));
      if (existing.length > 0) {
        throw new EmailAlreadyExistsError();
      }

      const passwordHash = await hashPassword(parsed.password);
      try {
        const [created] = await db
          .insert(users)
          .values({
            id: randomUUID(),
            name: parsed.name,
            email: parsed.email,
            passwordHash,
            role: parsed.role,
            createdAt: new Date(),
          })
          .returning({
            id: users.id,
            name: users.name,
            email: users.email,
            role: users.role,
            createdAt: users.createdAt,
          });

        if (!created) {
          throw new Error('failed to create user');
        }

        return {
          id: created.id,
          name: created.name ?? undefined,
          email: created.email,
          role: created.role,
          createdAt: created.createdAt,
        };
      } catch (err) {
        if (isUniqueViolation(err)) {
          throw new EmailAlreadyExistsError();
        }
        throw err;
      }
    },
  };
}
