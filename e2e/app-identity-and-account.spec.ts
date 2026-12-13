import { expect, test, type Page } from '@playwright/test';
import { loginThroughUi, useE2eUser } from './helper';

async function openMobileNavigation(page: Page): Promise<void> {
  const menuButton = page.getByRole('button', {
    name: /menu|navigation|sidebar|drawer/i,
  });
  await expect(menuButton).toBeVisible();
  await menuButton.click();

  const mobileNav = page.getByRole('navigation', {
    name: 'Mobile navigation',
  });
  await expect(mobileNav).toBeVisible();
}

test.describe('App identity and SiapKerja account placement', () => {
  const e2eUser = useE2eUser('identity-account');

  test('presents the same app identity across sign-in, desktop shell, mobile drawer, and document title', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/login');

    const signInBrand = page.getByRole('img', {
      name: 'MonevGuard',
      exact: true,
    });
    await expect(signInBrand).toBeVisible();

    // 1. Document title on sign-in
    await expect(page).toHaveTitle('MonevGuard');

    // 2. Desktop shell (sidebar + document title)
    await loginThroughUi(page, e2eUser);
    await expect(page).toHaveTitle('MonevGuard');

    const desktopShell = page.locator('aside').first();
    await expect(
      desktopShell.getByRole('img', { name: 'MonevGuard', exact: true })
    ).toBeVisible();

    await desktopShell
      .getByRole('button', { name: 'Collapse sidebar' })
      .click();
    await expect(desktopShell).toHaveCSS('width', '80px');
    const sidebarBounds = await desktopShell.boundingBox();
    const logoBounds = await desktopShell
      .getByRole('img', { name: 'MonevGuard mark' })
      .boundingBox();
    const expandButtonBounds = await desktopShell
      .getByRole('button', { name: 'Expand sidebar' })
      .boundingBox();

    if (!sidebarBounds || !logoBounds || !expandButtonBounds) {
      throw new Error('Expected collapsed sidebar controls to have bounds');
    }

    expect(
      Math.abs(
        logoBounds.x +
          logoBounds.width / 2 -
          (sidebarBounds.x + sidebarBounds.width / 2)
      )
    ).toBeLessThanOrEqual(1);
    expect(logoBounds.y + logoBounds.height).toBeLessThanOrEqual(
      expandButtonBounds.y
    );

    await desktopShell.getByRole('button', { name: 'Expand sidebar' }).click();
    await expect(desktopShell).toHaveCSS('width', '240px');

    // 3. Mobile navigation drawer (390px)
    await page.setViewportSize({ width: 390, height: 844 });
    await openMobileNavigation(page);

    await expect(
      page.getByRole('heading', { name: 'MonevGuard', exact: true })
    ).toBeVisible();
    await expect(page).toHaveTitle('MonevGuard');
  });

  test('lets users find and manage SiapKerja account details from /profile', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await loginThroughUi(page, e2eUser);

    await page.goto('/profile');
    await expect(page).toHaveURL('/profile');

    const connection = page.getByRole('region', {
      name: /siapkerja connection/i,
    });
    await expect(connection).toBeVisible();

    const managementControl = connection
      .getByRole('button', {
        name: /verify|connect|save|update|disconnect|unlink/i,
      })
      .first();
    await expect(managementControl).toBeVisible();
  });

  test('Overview account summary links to /profile instead of duplicating SiapKerja form controls', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await loginThroughUi(page, e2eUser);

    const status = page.getByRole('region', {
      name: /siapkerja account status/i,
    });
    await expect(status).toBeVisible();

    const duplicatedControls = status.getByRole('button', {
      name: /verify|connect siapkerja|save credentials/i,
    });
    await expect(duplicatedControls).toHaveCount(0);

    const profileLink = status.getByRole('link', {
      name: /connect account|manage account/i,
    });
    await expect(profileLink).toHaveAttribute('href', '/profile');
    await profileLink.click();
    await expect(page).toHaveURL('/profile');
  });
});
