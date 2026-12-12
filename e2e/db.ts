import path from 'node:path';
import { drizzle } from 'drizzle-orm/postgres-js';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import postgres from 'postgres';

const DEFAULT_E2E_DATABASE_URL =
  'postgres://postgres:root_password@localhost:5432/test_db';

const MIGRATIONS_FOLDER = path.resolve(
  import.meta.dirname,
  '../packages/db/drizzle'
);

export function getE2eDatabaseUrl(): string {
  return process.env.DATABASE_URL ?? DEFAULT_E2E_DATABASE_URL;
}

export async function ensureDatabaseAndMigrate(
  databaseUrl: string
): Promise<void> {
  const url = new URL(databaseUrl);
  const dbName = url.pathname.slice(1);
  const adminUrl = `${url.protocol}//${url.username}:${url.password}@${url.hostname}:${url.port}/postgres`;

  const adminSql = postgres(adminUrl);
  try {
    const existing =
      await adminSql`SELECT 1 FROM pg_database WHERE datname = ${dbName}`;
    if (existing.length === 0) {
      await adminSql.unsafe(`CREATE DATABASE "${dbName}"`);
    }
  } finally {
    await adminSql.end();
  }

  const migrationSql = postgres(databaseUrl, { max: 1 });
  try {
    await migrate(drizzle(migrationSql), {
      migrationsFolder: MIGRATIONS_FOLDER,
    });
  } finally {
    await migrationSql.end();
  }
}

export async function createE2eUser(
  databaseUrl: string,
  user: { id: string; name: string; email: string; role: 'admin' | 'user' }
): Promise<void> {
  const sql = postgres(databaseUrl, { max: 1 });
  // bcrypt hash for "password123"
  const passwordHash =
    '$2b$10$/W0WAoqhJkNoV5..MEq/JujDUTCAusr5xBksbG6JLv84XMq2H4bay';
  try {
    await sql`
      INSERT INTO users (id, name, email, password_hash, role, created_at, failed_attempts)
      VALUES (${user.id}, ${user.name}, ${user.email}, ${passwordHash}, ${user.role}, NOW(), 0)
    `;
  } finally {
    await sql.end();
  }
}

export async function cleanupE2eUser(
  databaseUrl: string,
  userId: string
): Promise<void> {
  const sql = postgres(databaseUrl, { max: 1 });
  try {
    await sql`DELETE FROM refresh_tokens WHERE user_id = ${userId}`;
    await sql`DELETE FROM users WHERE id = ${userId}`;
  } finally {
    await sql.end();
  }
}

export async function cleanupE2eUsers(databaseUrl: string): Promise<void> {
  const sql = postgres(databaseUrl, { max: 1 });
  try {
    await sql`
      DELETE FROM refresh_tokens
      WHERE user_id IN (
        SELECT id FROM users WHERE email LIKE 'e2e-%@example.com'
      )
    `;
    await sql`DELETE FROM users WHERE email LIKE 'e2e-%@example.com'`;
  } finally {
    await sql.end();
  }
}

export async function updateE2eUserRole(
  databaseUrl: string,
  userId: string,
  role: 'admin' | 'user'
): Promise<void> {
  const sql = postgres(databaseUrl, { max: 1 });
  try {
    await sql`
      UPDATE users
      SET role = ${role}
      WHERE id = ${userId}
    `;
  } finally {
    await sql.end();
  }
}
