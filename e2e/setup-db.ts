import {
  cleanupE2eUsers,
  ensureDatabaseAndMigrate,
  getE2eDatabaseUrl,
} from './db';

const databaseUrl = getE2eDatabaseUrl();
await ensureDatabaseAndMigrate(databaseUrl);
await cleanupE2eUsers(databaseUrl);
