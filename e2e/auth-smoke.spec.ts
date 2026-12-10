import { expect, test, type Page } from '@playwright/test';
import { cleanupE2eUsers, getE2eDatabaseUrl } from './db';

function createTestUser() {
  const uniqueSuffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  return {
    name: `E2E User ${uniqueSuffix}`,
    email: `e2e-${uniqueSuffix}@example.com`,
    password: 'StrongPassword123!',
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
  test.afterAll(async () => {
    await cleanupE2eUsers(getE2eDatabaseUrl());
  });

  test('verifies register → login → dashboard → profile → logout', async ({
    page,
  }) => {
    const user = createTestUser();

    await page.goto('/');
    await expect(page).toHaveURL('/login');
    await expect(
      page.getByRole('heading', { name: 'Access your workspace' })
    ).toBeVisible();

    await page.goto('/register');
    await expect(
      page.getByRole('heading', { name: 'Create an account' })
    ).toBeVisible();

    await page.getByLabel('Name').fill(user.name);
    await page.getByLabel('Email').fill(user.email);
    await page.getByLabel('Password').fill(user.password);
    await page.getByRole('button', { name: 'Create account' }).click();

    await expectDashboardVisible(page);

    await openProfile(page);
    await logoutFromProfile(page);

    await page.getByLabel('Email').fill(user.email);
    await page.getByLabel('Password').fill(user.password);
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
