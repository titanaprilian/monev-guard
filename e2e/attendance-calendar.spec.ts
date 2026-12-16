import { expect, test } from '@playwright/test';
import {
  loginThroughUi,
  mockConnectedGuardRoute,
  mockJsonRoute,
  useE2eUser,
} from './helper';
import type { MagangHubAttendance } from '../packages/contracts/src/index';

function jakartaToday(): string {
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

const attendanceDate = jakartaToday();
const attendanceDay = Number(attendanceDate.slice(-2));
const attendance: MagangHubAttendance = {
  id: 'e2e-calendar-attendance',
  date: attendanceDate,
  status: 'PRESENT',
  createdAt: `${attendanceDate}T01:00:00.000Z`,
  approvalStatus: 'APPROVED',
  reviewedAt: null,
  leaveReason: null,
  latitude: null,
  longitude: null,
  checkInTime: '08:02:15',
  checkOutTime: null,
  notes: 'Verified by the supervisor',
  dailyLog: null,
};

const user = useE2eUser('attendance-calendar');

test.describe('Attendance calendar on Overview', () => {
  test('renders before the range request completes and loads the selected day panel', async ({
    page,
  }) => {
    let notifyRangeRequest!: () => void;
    let releaseRange!: () => void;
    const rangeRequested = new Promise<void>((resolve) => {
      notifyRangeRequest = resolve;
    });
    const rangeResponse = new Promise<void>((resolve) => {
      releaseRange = resolve;
    });

    await page.route(
      (url) => url.pathname === '/attendances' && url.search.length > 0,
      async (route) => {
        notifyRangeRequest();
        await rangeResponse;
        await route.fulfill({
          contentType: 'application/json',
          body: JSON.stringify({ data: [] }),
        });
      }
    );
    await mockConnectedGuardRoute(page);
    await loginThroughUi(page, user);
    await rangeRequested;

    const calendar = page.getByRole('table', {
      name: /attendance calendar/i,
    });
    await expect(calendar).toBeVisible();
    const dateButton = calendar.getByRole('button', {
      name: new RegExp(`${attendanceDay},\\s*\\d{4}, attendance loading`, 'i'),
    });
    await dateButton.click();

    const panel = page.getByRole('region', {
      name: /selected day details/i,
    });
    await expect(panel.getByRole('status')).toContainText(
      'Loading attendance details...'
    );
    releaseRange();
    await expect(
      panel.getByText('No attendance record for this date.')
    ).toBeVisible();
  });

  test('shows attendance markers and read-only details on phone and desktop', async ({
    page,
  }) => {
    await mockJsonRoute(
      page,
      (url) => url.pathname === '/attendances' && url.search.length > 0,
      'GET',
      [attendance]
    );
    await mockConnectedGuardRoute(page);
    await loginThroughUi(page, user);

    for (const width of [390, 1280]) {
      await page.setViewportSize({ width, height: 844 });
      const calendar = page.getByRole('table', {
        name: /attendance calendar/i,
      });
      await expect(calendar).toBeVisible();
      const dayButton = page.getByRole('button', {
        name: new RegExp(`${attendanceDay},\\s*\\d{4}, PRESENT`, 'i'),
      });
      await dayButton.click();
      await expect(dayButton).toHaveAttribute('aria-pressed', 'true');

      const panel = page.getByRole('region', {
        name: /selected day details/i,
      });
      await expect(
        panel.getByRole('heading', { name: /attendance for/i })
      ).toBeVisible();
      await expect(panel.getByText('Present')).toBeVisible();
      await expect(panel.getByText('Approved')).toBeVisible();
      await expect(panel.getByText('Verified by the supervisor')).toBeVisible();
    }
  });
});
