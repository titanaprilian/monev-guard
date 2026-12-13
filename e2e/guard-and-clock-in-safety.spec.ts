import { expect, Locator, test, type Page } from '@playwright/test';
import type {
  ClockInDryRunResult,
  GuardConfig,
} from '../packages/contracts/src/index';
import { E2eUser, loginThroughUi, mockJsonRoute, useE2eUser } from './helper';

const PROFILE_LOCATION = 'PT Contoh Indonesia, Jl. Sudirman No. 1';

const guardedDryRunFixture: ClockInDryRunResult = {
  date: '2026-01-01',
  state: 'guarded',
  guard: {
    status: 'blocked',
    reason: 'off_day',
    holiday: null,
  },
  location: {
    name: PROFILE_LOCATION,
    latitude: -6.2,
    longitude: 106.8,
    fromProfile: true,
  },
  attendanceId: null,
  queuedEntries: [
    {
      id: 'e2e-guarded-log-entry',
      activityLog: 'E2E guarded activity',
      lessonLearned: 'E2E guarded lesson',
      obstacles: 'E2E guarded obstacle',
      position: 0,
      used: false,
      usedAt: null,
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    },
  ],
  selectedEntryId: 'e2e-guarded-log-entry',
  holidayWarning: null,
};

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

type ClockInSubmission = {
  url: string;
  body: Record<string, unknown> | null;
};

async function mockGuardedClockIn(page: Page): Promise<ClockInSubmission[]> {
  const submissions: ClockInSubmission[] = [];

  await mockJsonRoute(
    page,
    (url) => url.pathname === '/clock-in/dry-run',
    'POST',
    guardedDryRunFixture
  );
  await mockJsonRoute(
    page,
    (url) => url.pathname === '/clock-in/logs',
    'GET',
    []
  );

  await page.route(
    (url) => url.pathname === '/clock-in',
    async (route) => {
      if (route.request().method() !== 'POST') {
        await route.continue();
        return;
      }
      const rawBody = route.request().postData();
      submissions.push({
        url: route.request().url(),
        body: rawBody ? (JSON.parse(rawBody) as Record<string, unknown>) : null,
      });
      await route.fulfill({
        contentType: 'application/json',
        body: JSON.stringify({
          data: {
            outcome: 'succeeded',
            log: {
              id: 'e2e-override-log',
              outcome: 'succeeded',
              reason: null,
              createdAt: '2026-01-01T10:00:00.000Z',
            },
          },
        }),
      });
    }
  );

  return submissions;
}

async function triggerGuardOverride(
  page: Page,
  e2eUser: E2eUser,
  pendingReason: string
): Promise<{ confirmDialog: Locator; submissions: ClockInSubmission[] }> {
  await page.setViewportSize({ width: 1280, height: 900 });
  const submissions = await mockGuardedClockIn(page);
  await loginThroughUi(page, e2eUser);

  await page.goto('/clock-in');
  await expect(page).toHaveURL('/clock-in');

  const overrideButton = page.getByRole('button', { name: /override guard/i });
  await expect(overrideButton).toBeEnabled();
  await overrideButton.click();

  const confirmDialog = page
    .getByRole('alertdialog')
    .or(page.getByRole('dialog'));
  if ((await confirmDialog.count()) === 0 || submissions.length > 0) {
    test.fail(true, pendingReason);
  }

  return { confirmDialog, submissions };
}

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

test.describe('Guard configuration and clock-in override safety', () => {
  const e2eUser = useE2eUser('guard-safety');

  test('requires explicit confirmation before submitting a Guard override', async ({
    page,
  }) => {
    const { confirmDialog, submissions } = await triggerGuardOverride(
      page,
      e2eUser,
      'Pending UI follow-up: require explicit confirmation before submitting a Guard override'
    );

    expect(submissions).toEqual([]);
    await expect(confirmDialog).toBeVisible();

    const confirmButton = confirmDialog.getByRole('button', {
      name: /confirm|submit|proceed|override/i,
    });
    await expect(confirmButton).toBeVisible();
    await confirmButton.click();

    await expect.poll(() => submissions.length).toBe(1);
    expect(submissions[0]?.body).toMatchObject({ force: true });
  });

  test('lets users cancel a Guard override without submitting', async ({
    page,
  }) => {
    const { confirmDialog, submissions } = await triggerGuardOverride(
      page,
      e2eUser,
      'Pending UI follow-up: allow canceling a Guard override without submitting'
    );

    await expect(confirmDialog).toBeVisible();

    const cancelButton = confirmDialog.getByRole('button', {
      name: /cancel|keep|back|close/i,
    });
    await expect(cancelButton).toBeVisible();
    await cancelButton.click();

    await expect(confirmDialog).toBeHidden();
    await expect(page).toHaveURL('/clock-in');
    expect(submissions).toEqual([]);
  });

  test('does not silently discard unsaved Guard edits when navigating away', async ({
    page,
  }) => {
    await openGuardSettings(page, e2eUser);

    const clockInTimeInput = page.getByLabel('Clock-in time (WIB)');
    await expect(clockInTimeInput).toHaveValue('17:30');
    await clockInTimeInput.fill('18:45');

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
    await expect(clockInTimeInput).toHaveValue('18:45');
  });

  test('distinguishes the effective check-in location from an optional location override', async ({
    page,
  }) => {
    await openGuardSettings(page, e2eUser);

    await expect(page.getByText(PROFILE_LOCATION)).toBeVisible();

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
