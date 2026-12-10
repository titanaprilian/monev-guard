import { expect, test, type Page } from '@playwright/test';
import { cleanupE2eUsers, createE2eUser, getE2eDatabaseUrl } from './db';

function createTestUser() {
  const uniqueSuffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  return {
    id: `e2e-${uniqueSuffix}`,
    name: `E2E User ${uniqueSuffix}`,
    email: `e2e-${uniqueSuffix}@example.com`,
    password: 'password123',
    role: 'user' as const,
  };
}

async function expectDashboardVisible(page: Page) {
  await expect(page).toHaveURL('/');
  await expect(
    page.getByRole('heading', { name: 'System Overview' })
  ).toBeVisible();
}

async function openProfile(page: Page) {
  await page.getByRole('link', { name: 'Account & Sessions' }).click();
  await expect(page).toHaveURL('/profile');
}

async function logoutFromProfile(page: Page) {
  await page
    .getByRole('main')
    .getByRole('button', { name: 'Logout', exact: true })
    .click();
  await expect(page).toHaveURL('/login');
}

test.describe('Authentication smoke flow', () => {
  const user = createTestUser();

  test.beforeAll(async () => {
    await createE2eUser(getE2eDatabaseUrl(), user);
  });

  test.afterAll(async () => {
    await cleanupE2eUsers(getE2eDatabaseUrl());
  });

  test('verifies /register disabled and login → dashboard → profile → logout', async ({
    page,
  }) => {
    await page.goto('/');
    await expect(page).toHaveURL('/login');
    await expect(
      page.getByRole('heading', { name: 'Access your workspace' })
    ).toBeVisible();
    await expect(
      page.getByRole('link', { name: /create account/i })
    ).toHaveCount(0);

    await page.goto('/register');
    await expect(page).toHaveURL('/login');

    await page.getByLabel('Email').fill(user.email);
    await page.getByLabel('Password', { exact: true }).fill(user.password);
    await page.getByRole('button', { name: 'Sign in' }).click();

    await expectDashboardVisible(page);

    await openProfile(page);
    const main = page.getByRole('main');
    await expect(
      main.getByRole('heading', { name: 'Account & Sessions' })
    ).toBeVisible();
    await expect(
      main.getByText('Active Session', { exact: true })
    ).toBeVisible();
    await expect(main.getByText(user.name, { exact: true })).toBeVisible();
    await expect(main.getByText(user.email, { exact: true })).toBeVisible();

    await logoutFromProfile(page);

    await page.goto('/');
    await expect(page).toHaveURL('/login');

    await page.goto('/profile');
    await expect(page).toHaveURL('/login');
  });
});
