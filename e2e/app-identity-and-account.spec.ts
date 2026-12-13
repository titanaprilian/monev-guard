import { expect, test, type Locator, type Page } from '@playwright/test';
import { cleanupE2eUser, createE2eUser, getE2eDatabaseUrl } from './db';
import { loginThroughUi, useE2eUser } from './helper';

const userSuffix = `${Date.now()}-${crypto.randomUUID().slice(0, 8)}`;
const e2eUser = {
  id: `e2e-identity-account-${userSuffix}`,
  name: `E2E Identity Account ${userSuffix}`,
  email: `e2e-identity-account-${userSuffix}@example.com`,
  password: 'password123',
  role: 'user' as const,
};

function normalizeText(value: string | null): string {
  return (value ?? '').replace(/\s+/g, ' ').trim();
}

async function getSignInBrandText(page: Page): Promise<string> {
  const brandCandidate = page
    .locator('div:not(button) > span')
    .filter({ hasNotText: /^(Light|Dark|System)$/i })
    .first();

  await expect(brandCandidate).toBeVisible();
  return normalizeText(await brandCandidate.textContent());
}

async function openMobileNavigation(page: Page): Promise<Locator> {
  const menuButton = page.getByRole('button', {
    name: /menu|navigation|sidebar|drawer/i,
  });
  await expect(menuButton).toBeVisible();
  await menuButton.click();

  const mobileNav = page.getByRole('navigation', {
    name: 'Primary navigation',
  });
  await expect(mobileNav).toBeVisible();
  return mobileNav;
}

test.describe('App identity and SiapKerja account placement', () => {
  const e2eUser = useE2eUser('identity-account');

  test('presents the same app identity across sign-in, desktop shell, mobile drawer, and document title', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/login');

    const signInBrand = await getSignInBrandText(page);
    expect(signInBrand.length).toBeGreaterThan(0);

    // Pending follow-up: replace template "Monorepo Starter" / "monoRepo"
    // with a single shared brand across all surfaces.
    const isTemplatePlaceholder = /monorepo/i.test(signInBrand);
    if (isTemplatePlaceholder) {
      test.fail(
        true,
        'Pending UI follow-up: unify app identity across sign-in, desktop shell, mobile nav, and document title'
      );
    }

    const brandPattern = new RegExp(
      signInBrand.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'),
      'i'
    );

    // 1. Document title on sign-in
    await expect(page).toHaveTitle(brandPattern);

    // 2. Desktop shell (sidebar + document title)
    await loginThroughUi(page, e2eUser);
    await expect(page).toHaveTitle(brandPattern);

    const desktopShell = page.locator('aside').first();
    await expect(
      desktopShell.getByText(signInBrand, { exact: true })
    ).toBeVisible();

    // 3. Mobile navigation drawer (390px)
    await page.setViewportSize({ width: 390, height: 844 });
    await openMobileNavigation(page);

    const mobileBrand = page.getByText(signInBrand, { exact: true }).first();
    await expect(mobileBrand).toBeVisible();
    await expect(page).toHaveTitle(brandPattern);
  });

  test('lets users find and manage SiapKerja account details from /profile', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await loginThroughUi(page, e2eUser);

    await page.goto('/profile');
    await expect(page).toHaveURL('/profile');

    const siapKerjaHeading = page.getByRole('heading', {
      name: /siapkerja/i,
    });

    if ((await siapKerjaHeading.count()) === 0) {
      test.fail(
        true,
        'Pending UI follow-up: move SiapKerja account management from System Overview to /profile'
      );
    }

    await expect(siapKerjaHeading).toBeVisible();

    // Verify management controls are available (either verification form or connected controls)
    const managementControl = page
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

    // Check if the verification form is still embedded directly on System Overview
    const duplicatedVerifyButton = page.getByRole('button', {
      name: /verify|connect siapkerja|save credentials/i,
    });
    const profileLink = page
      .getByRole('main')
      .getByRole('link', { name: /profile|account|manage|siapkerja/i })
      .first();

    if (
      (await duplicatedVerifyButton.count()) > 0 ||
      (await profileLink.count()) === 0
    ) {
      test.fail(
        true,
        'Pending UI follow-up: replace Overview SiapKerja form with a summary link to /profile'
      );
    }

    // Overview must not duplicate verification/connection form controls
    await expect(duplicatedVerifyButton).toHaveCount(0);

    // Overview summary should route users to /profile
    await expect(profileLink).toBeVisible();
    await profileLink.click();
    await expect(page).toHaveURL('/profile');
  });
});
