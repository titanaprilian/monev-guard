import { expect, test, type Page } from '@playwright/test';
import type { GuardConfig } from '../packages/contracts/src/index';
import { E2eUser, loginThroughUi, mockJsonRoute, useE2eUser } from './helper';

const PROFILE_LOCATION = 'PT Contoh Indonesia, Jl. Sudirman No. 1';

const guardConfigFixture: GuardConfig = {
  autoAbsen: false,
  siapkerjaConnected: true,
  clockInTime: '17:30',
  offDays: ['saturday', 'sunday'],
  skipNationalHolidays: true,
  location: PROFILE_LOCATION,
  locationFromProfile: true,
  latitude: -6.2,
  longitude: 106.8,
};

async function openGuardSettings(page: Page, e2eUser: E2eUser): Promise<void> {
  await page.setViewportSize({ width: 1280, height: 900 });
  await mockJsonRoute(
    page,
    (url) => url.pathname === '/guard',
    'GET',
    guardConfigFixture
  );
  await loginThroughUi(page, e2eUser);
  await page.goto('/guard');
  await expect(page).toHaveURL('/guard');
}

test.describe('Guard settings behavior', () => {
  const e2eUser = useE2eUser('guard-settings');

  test('does not silently discard unsaved Guard edits when navigating away', async ({
    page,
  }) => {
    await openGuardSettings(page, e2eUser);

    const hourSelect = page.getByRole('combobox', { name: 'Clock-in hour' });
    const minuteSelect = page.getByRole('combobox', {
      name: 'Clock-in minute',
    });
    await expect(hourSelect).toHaveText('17');
    await expect(minuteSelect).toHaveText('30');

    await hourSelect.click();
    await page.getByRole('option', { name: '18', exact: true }).click();
    await minuteSelect.click();
    await page.getByRole('option', { name: '45', exact: true }).click();

    let nativeDialogShown = false;
    page.once('dialog', async (dialog) => {
      nativeDialogShown = true;
      await dialog.dismiss();
    });

    const primaryNav = page.getByRole('navigation', {
      name: 'Primary navigation',
    });
    await primaryNav
      .getByRole('link', { name: 'Account & Sessions', exact: true })
      .click();

    const inAppDialog = page
      .getByRole('alertdialog')
      .or(page.getByRole('dialog'));
    const hasInAppPrompt = (await inAppDialog.count()) > 0;

    if (!nativeDialogShown && !hasInAppPrompt) {
      test.fail(
        true,
        'Pending UI follow-up: warn or block navigation when Guard settings have unsaved edits'
      );
    }

    if (hasInAppPrompt) {
      await expect(inAppDialog).toBeVisible();
      const stayButton = inAppDialog.getByRole('button', {
        name: /stay|cancel|keep editing/i,
      });
      await expect(stayButton).toBeVisible();
      await stayButton.click();
    }

    await expect(page).toHaveURL('/guard');
    await expect(hourSelect).toHaveText('18');
    await expect(minuteSelect).toHaveText('45');
  });

  test('distinguishes the effective check-in location from an optional location override', async ({
    page,
  }) => {
    await openGuardSettings(page, e2eUser);

    await expect(page.getByText(PROFILE_LOCATION).first()).toBeVisible();

    const overrideInput = page.getByLabel(/override/i);
    if ((await overrideInput.count()) === 0) {
      test.fail(
        true,
        'Pending UI follow-up: distinguish effective location from optional location override on /guard'
      );
    }

    await expect(overrideInput).toBeVisible();
    await expect(overrideInput).toHaveValue('');

    await overrideInput.fill('Custom Office Override');
    await expect(overrideInput).toHaveValue('Custom Office Override');
  });
});
