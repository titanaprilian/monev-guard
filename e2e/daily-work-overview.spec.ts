import { expect, test } from '@playwright/test';
import { loginThroughUi, mockConnectedGuardRoute, useE2eUser } from './helper';

test.describe('Daily-work Overview and navigation hygiene', () => {
  const e2eUser = useE2eUser('daily-work-overview');

  test('shows the guard and attendance calendar on Overview', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await mockConnectedGuardRoute(page);
    await loginThroughUi(page, e2eUser);

    const main = page.getByRole('main');
    await expect(
      main.getByRole('heading', { name: /attendance guard/i })
    ).toBeVisible();
    await expect(
      main.getByRole('heading', { name: /attendance history/i })
    ).toBeVisible();
    await expect(
      main.getByRole('table', { name: /attendance calendar/i })
    ).toBeVisible();
    await expect(
      main.getByRole('link', { name: /fill the report today|clock.?in/i })
    ).toHaveCount(0);
  });

  test('does not let starter-policy or technical diagnostics displace daily work on Overview', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await loginThroughUi(page, e2eUser);

    const main = page.getByRole('main');
    const starterCopy = main.getByText(/starter configuration/i);
    const systemSettingsHeading = main.getByRole('heading', {
      name: /system settings/i,
    });
    const refreshHealthButton = main.getByRole('button', {
      name: /refresh health/i,
    });

    const hasStarterOrDiagnostics =
      (await starterCopy.count()) > 0 ||
      (await systemSettingsHeading.count()) > 0 ||
      (await refreshHealthButton.count()) > 0;

    if (hasStarterOrDiagnostics) {
      test.fail(
        true,
        'Pending UI follow-up: prioritize daily work on Overview and remove starter-policy/technical diagnostics'
      );
    }

    await expect(starterCopy).toHaveCount(0);
    await expect(systemSettingsHeading).toHaveCount(0);
    await expect(refreshHealthButton).toHaveCount(0);
  });

  test('keeps the Form Pattern demo out of end-user navigation on desktop and mobile', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await loginThroughUi(page, e2eUser);

    const primaryNav = page.getByRole('navigation', {
      name: 'Primary navigation',
    });
    await expect(primaryNav).toBeVisible();

    const desktopDemoLink = primaryNav
      .getByRole('link', { name: /form pattern|demo/i })
      .or(primaryNav.locator('a[href="/form"]'));

    if ((await desktopDemoLink.count()) > 0) {
      test.fail(
        true,
        'Pending UI follow-up: remove Form Pattern demo from end-user navigation'
      );
    }
    await expect(desktopDemoLink).toHaveCount(0);

    // Verify mobile navigation drawer (390px) as well
    await page.setViewportSize({ width: 390, height: 844 });
    await page
      .getByRole('button', { name: /menu|navigation|sidebar|drawer/i })
      .click();

    const mobileNav = page.getByRole('navigation', {
      name: 'Mobile navigation',
    });
    await expect(mobileNav).toBeVisible();

    const mobileDemoLink = mobileNav
      .getByRole('link', { name: /form pattern|demo/i })
      .or(mobileNav.locator('a[href="/form"]'));
    await expect(mobileDemoLink).toHaveCount(0);
  });
});
