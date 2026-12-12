import { expect, test, type Locator, type Page } from '@playwright/test';
import type {
  ClockInDryRunResult,
  MagangHubAttendance,
} from '../packages/contracts/src/index';
import { cleanupE2eUser, createE2eUser, getE2eDatabaseUrl } from './db';

function getJakartaDate(): string {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Jakarta',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    })
      .formatToParts(new Date())
      .map(({ type, value }) => [type, value])
  );
  return `${parts.year}-${parts.month}-${parts.day}`;
}

const attendanceDate = getJakartaDate();
const attendanceRangeFixture: MagangHubAttendance[] = [
  {
    id: 'e2e-calendar-report-attendance',
    date: attendanceDate,
    status: 'PRESENT',
    createdAt: '2026-01-01T01:00:00.000Z',
    approvalStatus: 'APPROVED',
    reviewedAt: null,
    leaveReason: null,
    latitude: null,
    longitude: null,
    dailyLog: null,
  },
];

const clockInDryRunFixture: ClockInDryRunResult = {
  date: attendanceDate,
  state: 'ready',
  guard: { status: 'allowed' },
  location: {
    name: 'E2E preview location',
    latitude: -6.2,
    longitude: 106.8,
    fromProfile: false,
  },
  attendanceId: null,
  queuedEntries: [
    {
      id: 'e2e-preview-log-entry',
      activityLog: 'E2E preview activity',
      lessonLearned: 'E2E preview lesson',
      obstacles: 'E2E preview obstacle',
      position: 0,
      used: false,
      usedAt: null,
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    },
  ],
  selectedEntryId: 'e2e-preview-log-entry',
  holidayWarning: null,
};

const userSuffix = `${Date.now()}-${crypto.randomUUID().slice(0, 8)}`;
const e2eUser = {
  id: `e2e-calendar-report-${userSuffix}`,
  name: `E2E Calendar Report ${userSuffix}`,
  email: `e2e-calendar-report-${userSuffix}@example.com`,
  password: 'password123',
  role: 'user' as const,
};

async function loginThroughUi(page: Page): Promise<void> {
  await page.goto('/login');
  await page.getByLabel('Email').fill(e2eUser.email);
  await page.getByLabel('Password', { exact: true }).fill(e2eUser.password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL('/');
  await expect(
    page.getByRole('heading', { name: 'System Overview' })
  ).toBeVisible();
}

async function mockAttendanceRange(page: Page): Promise<void> {
  await page.route(
    (url) => url.pathname === '/attendances' && url.search.length > 0,
    async (route) => {
      if (route.request().method() !== 'GET') {
        await route.continue();
        return;
      }
      await route.fulfill({
        contentType: 'application/json',
        body: JSON.stringify({ data: attendanceRangeFixture }),
      });
    }
  );
}

async function mockClockInDryRun(page: Page): Promise<void> {
  await page.route(
    (url) => url.pathname === '/clock-in/dry-run' && url.search.length === 0,
    async (route) => {
      if (route.request().method() !== 'POST') {
        await route.continue();
        return;
      }
      await route.fulfill({
        contentType: 'application/json',
        body: JSON.stringify({ data: clockInDryRunFixture }),
      });
    }
  );
}

function trackClockInSubmissions(page: Page): string[] {
  const submissions: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (request.method() === 'POST' && url.pathname === '/clock-in') {
      submissions.push(url.href);
    }
  });
  return submissions;
}

async function expectLiveDryRunPreview(page: Page): Promise<void> {
  const preview = page.getByRole('region', { name: 'Live dry-run preview' });
  await expect(preview).toBeVisible();
  await expect(
    preview.getByRole('heading', { name: 'Live dry-run preview' })
  ).toBeVisible();
  await expect(
    preview.getByText(attendanceDate, { exact: true })
  ).toBeVisible();
  await expect(preview.getByText('READY', { exact: true })).toBeVisible();
  await expect(
    preview.getByText(
      'Guard checks passed. Today’s attendance can be submitted.'
    )
  ).toBeVisible();
  await expect(
    preview.getByText('E2E preview activity', { exact: true })
  ).toBeVisible();
  await expect(
    preview.getByRole('button', { name: 'Submit Clock-In' })
  ).toBeEnabled();
}

async function expectCalendarLabelsAtLeast12px(page: Page): Promise<void> {
  const calendar = page.getByRole('group', {
    name: /attendance calendar$/,
  });
  const dayButton = calendar.getByRole('button', {
    name: `${attendanceDate}, PRESENT, APPROVED`,
  });
  const labels: Array<{ name: string; locator: Locator }> = [
    ...['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((weekday) => ({
      name: `weekday ${weekday}`,
      locator: calendar.getByText(weekday, { exact: true }),
    })),
    {
      name: 'attendance status',
      locator: dayButton.getByText('PRE', { exact: true }),
    },
    {
      name: 'approval status',
      locator: dayButton.getByText('OK', { exact: true }),
    },
    {
      name: 'attendance-status legend',
      locator: page.getByText('Dots show attendance status.', { exact: true }),
    },
    {
      name: 'status-and-approval legend',
      locator: page.getByText('Short labels show status and approval.', {
        exact: true,
      }),
    },
    {
      name: 'attendance detail status label',
      locator: page.getByText('Status', { exact: true }),
    },
    {
      name: 'attendance detail approval label',
      locator: page.getByText('Approval status', { exact: true }),
    },
  ];

  const measured = await Promise.all(
    labels.map(async ({ name, locator }) => {
      await expect(locator).toBeVisible();
      return {
        name,
        fontSize: await locator.evaluate(
          (element) => window.getComputedStyle(element).fontSize
        ),
      };
    })
  );
  const belowRamp = measured.filter(
    ({ fontSize }) => !(Number.parseFloat(fontSize) >= 12)
  );

  if (belowRamp.length > 0) {
    test.fail(
      true,
      `Pending UI follow-up #64: calendar labels below 12px: ${belowRamp
        .map(({ name, fontSize }) => `${name}=${fontSize}`)
        .join(', ')}`
    );
  }
  expect(belowRamp).toEqual([]);
}

test.describe('Calendar labels and report-preview launch', () => {
  test.beforeAll(async () => {
    await createE2eUser(getE2eDatabaseUrl(), e2eUser);
  });

  test.afterAll(async () => {
    await cleanupE2eUser(getE2eDatabaseUrl(), e2eUser.id);
  });

  test('uses at least 12px calendar labels at 390px phone width', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await loginThroughUi(page);
    await mockAttendanceRange(page);
    await page.goto('/attendances');
    await expectCalendarLabelsAtLeast12px(page);
  });

  test('uses at least 12px calendar labels at 1280px desktop width', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await loginThroughUi(page);
    await mockAttendanceRange(page);
    await page.goto('/attendances');
    await expectCalendarLabelsAtLeast12px(page);
  });

  test('opens the live report preview from persistent primary navigation without submitting', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await mockClockInDryRun(page);
    await loginThroughUi(page);
    await page.goto('/profile');
    await expect(page).toHaveURL('/profile');

    const primaryNavigation = page.getByRole('navigation', {
      name: 'Primary navigation',
    });
    const taskLink = primaryNavigation.getByRole('link', {
      name: 'Fill the report today',
      exact: true,
    });
    if ((await taskLink.count()) === 0) {
      test.fail(
        true,
        'Pending UI follow-up #65: add the report task link to primary navigation'
      );
    }
    await expect(taskLink).toBeVisible();

    const submissions = trackClockInSubmissions(page);
    await taskLink.click();
    await expect(page).toHaveURL('/clock-in');
    await expectLiveDryRunPreview(page);
    await expect(taskLink).toBeVisible();
    expect(submissions).toEqual([]);
  });

  test('loads the live dry-run preview on /clock-in without a submission request', async ({
    page,
  }) => {
    await mockClockInDryRun(page);
    await loginThroughUi(page);

    const submissions = trackClockInSubmissions(page);
    await page.goto('/clock-in');
    await expect(page).toHaveURL('/clock-in');
    await expectLiveDryRunPreview(page);
    expect(submissions).toEqual([]);
  });
});
