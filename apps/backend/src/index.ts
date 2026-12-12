import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import { createDbClient, MIGRATIONS_FOLDER } from '@repo/db';
import { createApp } from './app';
import { createAuthenticationService } from './modules/authentication';
import { createMagangHubClient } from './modules/maganghub';
import { createAttendanceService } from './modules/attendances';
import { createClockInService } from './modules/clock-in';
import { createGuardService } from './modules/guard';
import { createSiapkerjaService } from './modules/siapkerja';

const encryptionSecret = process.env.ENCRYPTION_SECRET;
if (!encryptionSecret) {
  throw new Error('ENCRYPTION_SECRET is required');
}

const bundledMigrationsFolder = fileURLToPath(
  new URL('./drizzle', import.meta.url)
);
const migrationsFolder =
  process.env.DRIZZLE_MIGRATIONS_FOLDER ??
  (existsSync(bundledMigrationsFolder)
    ? bundledMigrationsFolder
    : MIGRATIONS_FOLDER);

const db = createDbClient(process.env.DATABASE_URL);
await migrate(db, { migrationsFolder });
const auth = createAuthenticationService(db);

const magangHub = createMagangHubClient();
const siapkerja = createSiapkerjaService(db, {
  magangHub,
  encryptionSecret,
});
const guard = createGuardService(db);
const attendance = createAttendanceService({ guard, magangHub, siapkerja });
const clockIn = createClockInService(db, { guard, magangHub, siapkerja });

const port = Number(process.env.PORT ?? 3000);

const app = createApp({ db, auth, siapkerja, attendance, clockIn }).listen(
  port
);

console.log(
  `🦊 Elysia is running at ${app.server?.hostname}:${app.server?.port}`
);

export type { App } from './app';
