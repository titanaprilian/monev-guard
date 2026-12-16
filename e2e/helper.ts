// e2e/helpers.ts
import { expect, test, type Page } from '@playwright/test';
import { cleanupE2eUser, createE2eUser, getE2eDatabaseUrl } from './db';

export interface E2eUser {
  id: string;
  name: string;
  email: string;
  password: string;
  role: 'user' | 'admin';
}

export function useE2eUser(
  prefix: string,
  role: 'user' | 'admin' = 'user'
): E2eUser {
  const suffix = `${Date.now()}-${crypto.randomUUID().slice(0, 8)}`;
  const user: E2eUser = {
    id: `e2e-${prefix}-${suffix}`,
    name: `E2E ${prefix} ${suffix}`,
    email: `e2e-${prefix}-${suffix}@example.com`,
    password: 'password123',
    role,
  };

  test.beforeAll(async () => {
    await createE2eUser(getE2eDatabaseUrl(), user);
  });

  test.afterAll(async () => {
    await cleanupE2eUser(getE2eDatabaseUrl(), user.id);
  });

  return user;
}

export async function mockConnectedGuardRoute(page: Page): Promise<void> {
  await mockJsonRoute(page, (url) => url.pathname === '/guard', 'GET', {
    autoAbsen: true,
    siapkerjaConnected: true,
    clockInTime: '17:00',
    offDays: ['saturday', 'sunday'],
    skipNationalHolidays: true,
    location: 'Office Jakarta',
    locationFromProfile: false,
    latitude: -6.2,
    longitude: 106.8,
  });
}

export async function dismissOnboardingIfPresent(page: Page): Promise<void> {
  const skip = page.getByRole('button', { name: 'Skip for now' });
  const heading = page.getByRole('heading', { name: 'Attendance Timecard' });
  await expect
    .poll(
      async () => {
        if (await skip.isVisible()) {
          await skip.click();
          return true;
        }
        return heading.isVisible();
      },
      { timeout: 15000 }
    )
    .toBe(true);
}

export async function loginThroughUi(
  page: Page,
  user: Pick<E2eUser, 'email' | 'password'>
): Promise<void> {
  await page.goto('/login');
  await page.getByLabel('Email').fill(user.email);
  await page.getByLabel('Password', { exact: true }).fill(user.password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL('/');
  await dismissOnboardingIfPresent(page);
  await expect(
    page.getByRole('heading', { name: 'Attendance Timecard' })
  ).toBeVisible();
}

export async function mockJsonRoute(
  page: Page,
  matcher: (url: URL) => boolean,
  method: 'GET' | 'POST',
  data: unknown
): Promise<void> {
  await page.route(matcher, async (route) => {
    if (
      route.request().method() !== method ||
      route.request().isNavigationRequest()
    ) {
      await route.continue();
      return;
    }
    await route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({ data }),
    });
  });
}
