import type { createApp } from '@/app';
import type {
  ClockInService,
  NotificationsService,
  SiapkerjaService,
} from '@repo/contracts';
import type { AttendanceService } from '../../src/modules/attendances';
import type { SiapkerjaMonevAccessProvider } from '../../src/modules/siapkerja';

export type App = ReturnType<typeof createApp>;

export interface RequestOptions {
  method?: string;
  path: string;
  headers?: Record<string, string>;
  body?: object;
  cookies?: Record<string, string>;
}

export interface RequestResult {
  status: number;
  headers: Headers;
  body: unknown;
  cookies: Record<string, string>;
}

export interface BuildAppOverrides {
  siapkerja?: SiapkerjaService & SiapkerjaMonevAccessProvider;
  attendance?: AttendanceService;
  clockIn?: ClockInService;
  notifications?: NotificationsService;
}

/**
 * Build a real `createApp` instance wired to the test database. Use this in
 * integration tests inside a `beforeAll` hook to share one Elysia instance per
 * test file.
 */
export async function buildApp(
  overrides: BuildAppOverrides = {}
): Promise<App> {
  const { createApp } = await import('@/app');
  const { createAuthenticationService } =
    await import('@/modules/authentication');
  const { createMagangHubClient } = await import('@/modules/maganghub');
  const { createAttendanceService } = await import('@/modules/attendances');
  const { createClockInService } = await import('@/modules/clock-in');
  const { createGuardService } = await import('@/modules/guard');
  const { createNotificationsService, createTelegramChannel } =
    await import('@/modules/notifications');
  const { createSiapkerjaService } = await import('@/modules/siapkerja');
  const { createDbClient } = await import('@repo/db');

  const db = createDbClient(process.env.DATABASE_URL);
  const auth = createAuthenticationService(db);
  const magangHub = createMagangHubClient();
  const siapkerja =
    overrides.siapkerja ??
    createSiapkerjaService(db, {
      magangHub,
      encryptionSecret:
        process.env.ENCRYPTION_SECRET ?? 'test-only-encryption-secret',
    });
  const guard = createGuardService(db);
  const attendance =
    overrides.attendance ??
    createAttendanceService({ guard, magangHub, siapkerja });
  const clockIn =
    overrides.clockIn ??
    createClockInService(db, { guard, magangHub, siapkerja });
  const notifications =
    overrides.notifications ??
    createNotificationsService(db, {
      channel: createTelegramChannel(),
    });

  return createApp({ db, auth, siapkerja, attendance, clockIn, notifications });
}

/**
 * Send a request through an Elysia app. Parses the JSON body and collects any
 * `Set-Cookie` headers into a `cookies` record.
 */
export async function request(
  app: App,
  options: RequestOptions
): Promise<RequestResult> {
  const url = new URL(options.path, 'http://localhost');
  const headers = new Headers();

  if (options.body) {
    headers.set('Content-Type', 'application/json');
  }

  if (options.headers) {
    for (const [key, value] of Object.entries(options.headers)) {
      headers.set(key, value);
    }
  }

  if (options.cookies) {
    const cookieHeader = Object.entries(options.cookies)
      .map(([name, value]) => `${name}=${value}`)
      .join('; ');
    headers.append('Cookie', cookieHeader);
  }

  const init: RequestInit = {
    method: options.method ?? 'GET',
    headers,
  };

  if (options.body) {
    init.body = JSON.stringify(options.body);
  }

  const response = await app.handle(new Request(url.toString(), init));
  const cookies = parseSetCookieHeaders(response.headers);

  let body: unknown;
  const text = await response.text();
  if (text) {
    try {
      body = JSON.parse(text);
    } catch {
      body = text;
    }
  }

  return {
    status: response.status,
    headers: response.headers,
    body,
    cookies,
  };
}

function parseSetCookieHeaders(headers: Headers): Record<string, string> {
  const cookies: Record<string, string> = {};
  const setCookie = headers.getSetCookie?.();

  if (!setCookie) {
    return cookies;
  }

  for (const raw of setCookie) {
    const [nameValue] = raw.split(';');
    if (!nameValue) continue;
    const [name, value] = nameValue.split('=');
    if (name && value !== undefined) {
      cookies[name.trim()] = value.trim();
    }
  }

  return cookies;
}
