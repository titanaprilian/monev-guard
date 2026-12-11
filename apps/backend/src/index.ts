import { createDbClient } from '@repo/db';
import { createApp } from './app';
import { createAuthenticationService } from './modules/authentication';
import { createMagangHubClient } from './modules/maganghub';
import { createSiapkerjaService } from './modules/siapkerja';

const db = createDbClient(process.env.DATABASE_URL);
const auth = createAuthenticationService(db);

const encryptionSecret = process.env.ENCRYPTION_SECRET;
if (!encryptionSecret) {
  throw new Error('ENCRYPTION_SECRET is required');
}

const siapkerja = createSiapkerjaService(db, {
  magangHub: createMagangHubClient(),
  encryptionSecret,
});

const port = Number(process.env.PORT ?? 3000);

const app = createApp({ db, auth, siapkerja }).listen(port);

console.log(
  `🦊 Elysia is running at ${app.server?.hostname}:${app.server?.port}`
);

export type { App } from './app';
