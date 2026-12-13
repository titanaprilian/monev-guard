import 'dotenv/config';
import { defineConfig, devices } from '@playwright/test';
import { getE2eDatabaseUrl } from './e2e/db';

const databaseUrl = getE2eDatabaseUrl();
const backendPort = process.env.E2E_BACKEND_PORT ?? '3000';
const webPort = process.env.E2E_WEB_PORT ?? '5173';
const backendUrl = `http://localhost:${backendPort}`;
const webUrl = `http://localhost:${webPort}`;

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: webUrl,
    headless: true,
    trace: 'retain-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  webServer: [
    {
      command:
        'bun e2e/setup-db.ts && bun --no-env-file --conditions=development run --cwd apps/backend src/index.ts',
      url: `${backendUrl}/health`,
      reuseExistingServer: !process.env.CI,
      stdout: 'pipe',
      stderr: 'pipe',
      timeout: 30_000,
      env: {
        NODE_ENV: 'test',
        PORT: backendPort,
        DATABASE_URL: databaseUrl,
        JWT_SECRET:
          process.env.JWT_SECRET ?? 'e2e-test-secret-do-not-use-in-production',
        ENCRYPTION_SECRET:
          process.env.ENCRYPTION_SECRET ??
          'e2e-encryption-secret-do-not-use-in-production',
        CORS_ORIGIN: webUrl,
      },
    },
    {
      command: `bun run --cwd apps/web dev --port ${webPort} --strictPort`,
      url: webUrl,
      reuseExistingServer: !process.env.CI,
      timeout: 30_000,
      env: {
        VITE_API_URL: backendUrl,
      },
    },
  ],
});
