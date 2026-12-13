import { expect, test, type Page } from '@playwright/test';
import { loginThroughUi, useE2eUser } from './helper';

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
  const user = useE2eUser('auth-smoke');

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

    await loginThroughUi(page, user);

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
