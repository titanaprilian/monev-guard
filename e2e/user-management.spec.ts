import { expect, test, type Page } from '@playwright/test';
import {
  cleanupE2eUsers,
  createE2eUser,
  getE2eDatabaseUrl,
  updateE2eUserRole,
} from './db';
import { dismissOnboardingIfPresent } from './helper';

interface SeededAccount {
  id: string;
  name: string;
  email: string;
  password: string;
  role: 'admin' | 'user';
}

function buildAccount(
  label: string,
  role: 'admin' | 'user',
  password = 'password123'
): SeededAccount {
  const uniqueSuffix = `${Date.now()}-${crypto.randomUUID().slice(0, 8)}`;
  return {
    id: `e2e-${label}-${uniqueSuffix}`,
    name: `E2E ${label} ${uniqueSuffix}`,
    email: `e2e-${label}-${uniqueSuffix}@example.com`,
    password,
    role,
  };
}

async function loginThroughUi(page: Page, email: string, password: string) {
  await page.goto('/login');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
}

async function expectDashboard(page: Page) {
  await expect(page).toHaveURL('/');
  await dismissOnboardingIfPresent(page);
  await expect(
    page.getByRole('heading', { name: 'Attendance Timecard' })
  ).toBeVisible();
}

async function loginAsAdminToUsers(page: Page, account: SeededAccount) {
  await loginThroughUi(page, account.email, account.password);
  await expectDashboard(page);

  await page.getByRole('link', { name: 'User Management' }).click();
  await expect(page).toHaveURL('/users');
  await expect(
    page.getByRole('heading', { name: 'User Management' })
  ).toBeVisible();
}

test.describe('User Management', () => {
  const adminUser = buildAccount('admin', 'admin');
  const regularUser = buildAccount('regular', 'user');
  const targetUser = buildAccount('target', 'user');
  const downgradeAdmin = buildAccount('downgrade', 'admin');

  test.beforeAll(async () => {
    const dbUrl = getE2eDatabaseUrl();
    await createE2eUser(dbUrl, adminUser);
    await createE2eUser(dbUrl, regularUser);
    await createE2eUser(dbUrl, targetUser);
    await createE2eUser(dbUrl, downgradeAdmin);
  });

  test.afterAll(async () => {
    await cleanupE2eUsers(getE2eDatabaseUrl());
  });

  test('hides User Management link and redirects /users to / for regular users', async ({
    page,
  }) => {
    await loginThroughUi(page, regularUser.email, regularUser.password);
    await expectDashboard(page);

    await expect(
      page.getByRole('link', { name: 'User Management' })
    ).toHaveCount(0);

    await page.goto('/users');
    await expectDashboard(page);
  });

  test('allows admin to view directory, see duplicate-email error, create user, and login as created user', async ({
    page,
    browser,
  }) => {
    const createdUser = buildAccount('created', 'user', 'created-pass-123');

    await loginAsAdminToUsers(page, adminUser);

    const adminRow = page.locator('tbody tr', { hasText: adminUser.email });
    await expect(adminRow).toBeVisible();
    await expect(adminRow.getByText('admin', { exact: true })).toBeVisible();

    const regularRow = page.locator('tbody tr', { hasText: regularUser.email });
    await expect(regularRow).toBeVisible();
    await expect(regularRow.getByText('user', { exact: true })).toBeVisible();

    await page.getByRole('button', { name: 'Add User' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();

    await dialog.getByLabel('Name').fill('Duplicate User');
    await dialog.getByLabel('Email').fill(regularUser.email);
    await dialog.getByLabel('Password', { exact: true }).fill('password123');
    await dialog.getByRole('button', { name: 'Create User' }).click();

    await expect(dialog.getByRole('alert')).toContainText(/already exists/i);

    await dialog.getByLabel('Name').fill(createdUser.name);
    await dialog.getByLabel('Email').fill(createdUser.email);
    await dialog
      .getByLabel('Password', { exact: true })
      .fill(createdUser.password);
    await dialog.getByLabel('Role').click();
    await page.getByRole('option', { name: 'user', exact: true }).click();
    await dialog.getByRole('button', { name: 'Create User' }).click();

    await expect(dialog).toBeHidden();

    const createdRow = page.locator('tbody tr', { hasText: createdUser.email });
    await expect(createdRow).toBeVisible();
    await expect(
      createdRow.getByText(createdUser.name, { exact: true })
    ).toBeVisible();

    const createdContext = await browser.newContext();
    try {
      const createdPage = await createdContext.newPage();
      await loginThroughUi(
        createdPage,
        createdUser.email,
        createdUser.password
      );
      await expectDashboard(createdPage);
    } finally {
      await createdContext.close();
    }
  });

  test('invalidates active session and old password when admin changes user password', async ({
    browser,
  }) => {
    const newPassword = 'updated-password-456';
    const targetContext = await browser.newContext();
    const adminContext = await browser.newContext();

    try {
      const targetPage = await targetContext.newPage();
      await loginThroughUi(targetPage, targetUser.email, targetUser.password);
      await expectDashboard(targetPage);

      await targetPage
        .getByRole('link', { name: 'Account & Sessions' })
        .click();
      await expect(targetPage).toHaveURL('/profile');
      await expect(
        targetPage
          .getByRole('main')
          .getByText('Active Session', { exact: true })
      ).toBeVisible();

      const adminPage = await adminContext.newPage();
      await loginThroughUi(adminPage, adminUser.email, adminUser.password);
      await expectDashboard(adminPage);

      await adminPage.getByRole('link', { name: 'User Management' }).click();
      await expect(adminPage).toHaveURL('/users');

      const targetRow = adminPage.locator('tbody tr', {
        hasText: targetUser.email,
      });
      await expect(targetRow).toBeVisible();
      await targetRow.getByRole('button', { name: 'Change Password' }).click();

      const dialog = adminPage.getByRole('dialog');
      await expect(dialog).toBeVisible();
      await dialog.getByLabel('New Password').fill(newPassword);
      await dialog.getByRole('button', { name: 'Update Password' }).click();
      await expect(dialog).toBeHidden();

      await targetPage.reload();
      await expect(targetPage).toHaveURL('/login');

      await loginThroughUi(targetPage, targetUser.email, targetUser.password);
      await expect(targetPage).toHaveURL('/login');
      await expect(targetPage.getByRole('alert')).toBeVisible();

      await loginThroughUi(targetPage, targetUser.email, newPassword);
      await expectDashboard(targetPage);
    } finally {
      await targetContext.close();
      await adminContext.close();
    }
  });

  test('revokes /users access on reload after live-DB role downgrade', async ({
    page,
  }) => {
    await loginAsAdminToUsers(page, downgradeAdmin);

    await updateE2eUserRole(getE2eDatabaseUrl(), downgradeAdmin.id, 'user');

    await page.reload();
    await expectDashboard(page);
    await expect(
      page.getByRole('link', { name: 'User Management' })
    ).toHaveCount(0);
  });
});
