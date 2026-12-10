import { randomUUID } from 'node:crypto';
import { and, asc, eq, or } from 'drizzle-orm';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import {
  EmailAlreadyExistsError,
  InvalidUserInputError,
  LastAdminDeletionError,
  LastAdminDemotionError,
  SelfDeletionNotAllowedError,
  SelfDemotionNotAllowedError,
  UserNotFoundError,
  type ChangeUserPasswordInput,
  type CreateUserInput,
  type DeleteUserInput,
  type UpdateUserInput,
  type User,
  type UserRole,
  type UsersService,
} from '@repo/contracts';
import { refreshTokens, users } from '@repo/db';
import { hashPassword } from '../../authentication';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_PASSWORD_LENGTH = 8;

function parsePassword(rawPassword: unknown): string {
  const password = typeof rawPassword === 'string' ? rawPassword : '';
  if (password.length < MIN_PASSWORD_LENGTH) {
    throw new InvalidUserInputError(
      `password must be at least ${MIN_PASSWORD_LENGTH} characters`
    );
  }
  return password;
}

function parseName(rawName: unknown): string {
  const name = typeof rawName === 'string' ? rawName.trim() : '';
  if (!name) {
    throw new InvalidUserInputError('name is required');
  }
  return name;
}

function parseEmail(rawEmail: unknown): string {
  const email =
    typeof rawEmail === 'string' ? rawEmail.trim().toLowerCase() : '';
  if (!email || !EMAIL_PATTERN.test(email)) {
    throw new InvalidUserInputError('valid email is required');
  }
  return email;
}

function parseRole(rawRole: unknown): UserRole {
  if (rawRole !== 'admin' && rawRole !== 'user') {
    throw new InvalidUserInputError('role must be admin or user');
  }
  return rawRole;
}

function parseCreateUserInput(input: CreateUserInput): {
  name: string;
  email: string;
  password: string;
  role: UserRole;
} {
  return {
    name: parseName(input.name),
    email: parseEmail(input.email),
    password: parsePassword(input.password),
    role: parseRole(input.role ?? 'user'),
  };
}

function parseUpdateUserInput(input: UpdateUserInput): {
  name: string;
  email: string;
  role: UserRole;
} {
  return {
    name: parseName(input.name),
    email: parseEmail(input.email),
    role: parseRole(input.role),
  };
}

type UserRowFields = Pick<User, 'id' | 'email' | 'role' | 'createdAt'> & {
  name: string | null;
};

const toUser = (row: UserRowFields): User => ({
  id: row.id,
  name: row.name ?? undefined,
  email: row.email,
  role: row.role,
  createdAt: row.createdAt,
});

async function revokeActiveRefreshTokens<
  THKT extends PgQueryResultHKT,
  TSchema extends Record<string, unknown>,
>(tx: PgDatabase<THKT, TSchema>, userId: string, now: Date): Promise<void> {
  await tx
    .update(refreshTokens)
    .set({
      revoked: true,
      revokedAt: now,
    })
    .where(
      and(eq(refreshTokens.userId, userId), eq(refreshTokens.revoked, false))
    );
}

async function assertNotLastAdmin<
  THKT extends PgQueryResultHKT,
  TSchema extends Record<string, unknown>,
>(tx: PgDatabase<THKT, TSchema>, errorFactory: () => Error): Promise<void> {
  const adminRows = await tx
    .select({ id: users.id })
    .from(users)
    .where(eq(users.role, 'admin'))
    .for('update');
  if (adminRows.length <= 1) {
    throw errorFactory();
  }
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

      return rows.map(toUser);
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

        return toUser(created);
      } catch (err) {
        if (isUniqueViolation(err)) {
          throw new EmailAlreadyExistsError();
        }
        throw err;
      }
    },

    async updateUser(input: UpdateUserInput): Promise<User> {
      const parsed = parseUpdateUserInput(input);
      const now = new Date();

      return db.transaction(async (tx) => {
        const [target] = await tx
          .select({
            id: users.id,
            name: users.name,
            email: users.email,
            role: users.role,
            createdAt: users.createdAt,
          })
          .from(users)
          .where(eq(users.id, input.userId));

        if (!target) {
          throw new UserNotFoundError();
        }

        if (target.role === 'admin' && parsed.role === 'user') {
          if (input.actorUserId === input.userId) {
            throw new SelfDemotionNotAllowedError();
          }
          await assertNotLastAdmin(tx, () => new LastAdminDemotionError());
        }

        const emailChanged = parsed.email !== target.email;
        const roleChanged = parsed.role !== target.role;
        if (emailChanged) {
          const existing = await tx
            .select({ id: users.id })
            .from(users)
            .where(eq(users.email, parsed.email));
          if (existing.length > 0) {
            throw new EmailAlreadyExistsError();
          }
        }

        const shouldInvalidateSessions = emailChanged || roleChanged;
        let updated:
          | {
              id: string;
              name: string | null;
              email: string;
              role: UserRole;
              createdAt: Date;
            }
          | undefined;

        try {
          [updated] = await tx
            .update(users)
            .set({
              name: parsed.name,
              email: parsed.email,
              role: parsed.role,
              ...(shouldInvalidateSessions ? { sessionsValidAfter: now } : {}),
            })
            .where(eq(users.id, input.userId))
            .returning({
              id: users.id,
              name: users.name,
              email: users.email,
              role: users.role,
              createdAt: users.createdAt,
            });
        } catch (err) {
          if (isUniqueViolation(err)) {
            throw new EmailAlreadyExistsError();
          }
          throw err;
        }

        if (!updated) {
          throw new UserNotFoundError();
        }

        if (shouldInvalidateSessions) {
          await revokeActiveRefreshTokens(tx, input.userId, now);
        }

        return toUser(updated);
      });
    },

    async changeUserPassword(input: ChangeUserPasswordInput): Promise<void> {
      const password = parsePassword(input.password);
      const passwordHash = await hashPassword(password);
      const now = new Date();

      await db.transaction(async (tx) => {
        const [updated] = await tx
          .update(users)
          .set({
            passwordHash,
            sessionsValidAfter: now,
            failedAttempts: 0,
            lockedUntil: null,
          })
          .where(eq(users.id, input.userId))
          .returning({ id: users.id });

        if (!updated) {
          throw new UserNotFoundError();
        }

        await revokeActiveRefreshTokens(tx, input.userId, now);
      });
    },

    async deleteUser(input: DeleteUserInput): Promise<void> {
      if (input.actorUserId === input.userId) {
        throw new SelfDeletionNotAllowedError();
      }

      await db.transaction(async (tx) => {
        const lockedRows = await tx
          .select({
            id: users.id,
            role: users.role,
          })
          .from(users)
          .where(or(eq(users.id, input.userId), eq(users.role, 'admin')))
          .orderBy(asc(users.id))
          .for('update');

        const target = lockedRows.find((row) => row.id === input.userId);
        if (!target) {
          throw new UserNotFoundError();
        }

        if (target.role === 'admin') {
          const adminCount = lockedRows.filter(
            (row) => row.role === 'admin'
          ).length;
          if (adminCount <= 1) {
            throw new LastAdminDeletionError();
          }
        }

        await tx
          .delete(refreshTokens)
          .where(eq(refreshTokens.userId, input.userId));

        await tx.delete(users).where(eq(users.id, input.userId));
      });
    },
  };
}
