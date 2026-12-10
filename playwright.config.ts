import { defineConfig, devices } from '@playwright/test';

const databaseUrl =
  process.env.DATABASE_URL ??
  'postgres://postgres:root_password@localhost:5432/test_db';

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: 'http://localhost:5173',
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
      url: 'http://localhost:3000/health',
      reuseExistingServer: !process.env.CI,
      timeout: 30_000,
      env: {
        NODE_ENV: 'test',
        PORT: '3000',
        DATABASE_URL: databaseUrl,
        JWT_SECRET:
          process.env.JWT_SECRET ?? 'e2e-test-secret-do-not-use-in-production',
        CORS_ORIGIN: 'http://localhost:5173',
      },
    },
    {
      command: 'bun run --cwd apps/web dev --port 5173 --strictPort',
      url: 'http://localhost:5173',
      reuseExistingServer: !process.env.CI,
      timeout: 30_000,
      env: {
        VITE_API_URL: 'http://localhost:3000',
      },
    },
  ],
});
