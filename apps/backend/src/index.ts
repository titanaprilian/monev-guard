import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import { createDbClient, MIGRATIONS_FOLDER } from '@repo/db';
import { createApp } from './app';
import { createAuthenticationService } from './modules/authentication';
import { createMagangHubClient } from './modules/maganghub';
import { createAttendanceService } from './modules/attendances';
import { createClockInService } from './modules/clock-in';
import { createAutoAbsenScheduler } from './modules/auto-absen-scheduler';
import { createGuardService } from './modules/guard';
import { createSiapkerjaService } from './modules/siapkerja';
import { registerShutdownSignals } from './lib/process-signals';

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
const autoAbsenScheduler = createAutoAbsenScheduler({ db, runner: clockIn });

const port = Number(process.env.PORT ?? 3000);

const app = createApp({ db, auth, siapkerja, attendance, clockIn }).listen(
  port
);

console.log(
  `🦊 Elysia is running at ${app.server?.hostname}:${app.server?.port}`
);

let shutdownPromise: Promise<void> | undefined;

function shutdown(signal: 'SIGINT' | 'SIGTERM'): Promise<void> {
  if (shutdownPromise) return shutdownPromise;

  shutdownPromise = (async () => {
    console.log(`Received ${signal}; shutting down`);
    const results = await Promise.allSettled([
      autoAbsenScheduler.stop(),
      app.stop(),
    ]);
    try {
      await db.$client.end();
    } catch (error) {
      console.error('Failed to close database connection', error);
      process.exitCode = 1;
    }

    for (const result of results) {
      if (result.status === 'rejected') {
        console.error('Failed to stop backend resource', result.reason);
        process.exitCode = 1;
      }
    }
  })();

  return shutdownPromise;
}

registerShutdownSignals(shutdown);
autoAbsenScheduler.start();

export type { App } from './app';
