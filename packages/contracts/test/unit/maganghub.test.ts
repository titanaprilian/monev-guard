import { describe, expect, expectTypeOf, it } from 'vitest';
import * as fc from 'fast-check';
import {
  MAGANGHUB_DEFAULT_URLS,
  MAGANGHUB_ENDPOINTS,
  MagangHubApiError,
  MagangHubSsoError,
  MagangHubTimeoutError,
  MagangHubUnauthorizedError,
  type MagangHubAttendance,
  type MagangHubAttendanceStatus,
  type MagangHubAttendancesQuery,
  type MagangHubClient,
  type MagangHubCredentials,
  type MagangHubDailyLog,
  type MagangHubDailyLogsQuery,
  type MagangHubEndpointId,
  type MagangHubHoliday,
  type MagangHubListQuery,
  type MagangHubPaginatedResult,
  type MagangHubProfile,
  type MagangHubSession,
  type MagangHubSsoStep,
  type MagangHubSystemTime,
  type SubmitAttendanceWithDailyLogInput,
  type UpdateAttendanceInput,
  type UpdateAttendanceWithDailyLogInput,
} from '../../src';

describe('MagangHub default URLs', () => {
  it('exports the documented default base URLs', () => {
    expect(MAGANGHUB_DEFAULT_URLS).toEqual({
      monevApi: 'https://monev-api.maganghub.kemnaker.go.id/api/v1',
      kemnakerSso: 'https://account.kemnaker.go.id',
      webOrigin: 'https://monev.maganghub.kemnaker.go.id',
    });
  });
});

describe('MagangHub endpoint catalog', () => {
  it('registers all 13 endpoints (5 SSO + 8 Monev API)', () => {
    const entries = Object.values(MAGANGHUB_ENDPOINTS);
    expect(entries).toHaveLength(13);

    const ssoEntries = entries.filter((entry) => entry.category === 'sso');
    const monevEntries = entries.filter((entry) => entry.category === 'monev');

    expect(ssoEntries).toHaveLength(5);
    expect(monevEntries).toHaveLength(8);
  });

  it('orders the 5-step Kemnaker SSO flow sequentially from 1 to 5', () => {
    const ssoSteps = Object.values(MAGANGHUB_ENDPOINTS)
      .filter((entry) => entry.category === 'sso')
      .sort((a, b) => (a.stepOrder ?? 0) - (b.stepOrder ?? 0));

    expect(ssoSteps.map((step) => step.stepOrder)).toEqual([1, 2, 3, 4, 5]);
    expect(
      ssoSteps.map((step) => [step.service, step.method, step.path])
    ).toEqual([
      ['monev-api', 'GET', '/auth/login'],
      ['kemnaker-sso', 'GET', '/login'],
      ['kemnaker-sso', 'POST', '/auth/login'],
      ['kemnaker-sso', 'GET', '/oauth/authorize'],
      ['monev-api', 'GET', '/auth/login/callback'],
    ]);
  });

  it('registers all 8 Monev API endpoints with expected methods, paths, and auth flags', () => {
    const monevEndpoints = Object.values(MAGANGHUB_ENDPOINTS)
      .filter((entry) => entry.category === 'monev')
      .map((entry) => ({
        id: entry.id,
        service: entry.service,
        method: entry.method,
        path: entry.path,
        requiresAuth: entry.requiresAuth,
      }));

    expect(monevEndpoints).toEqual([
      {
        id: 'getProfile',
        service: 'monev-api',
        method: 'GET',
        path: '/users/me',
        requiresAuth: true,
      },
      {
        id: 'listDailyLogs',
        service: 'monev-api',
        method: 'GET',
        path: '/daily-logs',
        requiresAuth: true,
      },
      {
        id: 'listAttendances',
        service: 'monev-api',
        method: 'GET',
        path: '/attendances',
        requiresAuth: true,
      },
      {
        id: 'submitAttendanceWithDailyLog',
        service: 'monev-api',
        method: 'POST',
        path: '/attendances/with-daily-log',
        requiresAuth: true,
      },
      {
        id: 'updateAttendanceWithDailyLog',
        service: 'monev-api',
        method: 'PUT',
        path: '/attendances/{id}/with-daily-log',
        requiresAuth: true,
      },
      {
        id: 'updateAttendance',
        service: 'monev-api',
        method: 'PUT',
        path: '/attendances/{id}',
        requiresAuth: true,
      },
      {
        id: 'getSystemTime',
        service: 'monev-api',
        method: 'GET',
        path: '/system/time',
        requiresAuth: true,
      },
      {
        id: 'listHolidays',
        service: 'monev-api',
        method: 'GET',
        path: '/holidays',
        requiresAuth: true,
      },
    ]);
  });

  it('keys every catalog entry by its id', () => {
    for (const [key, definition] of Object.entries(MAGANGHUB_ENDPOINTS)) {
      expect(definition.id).toBe(key as MagangHubEndpointId);
      expect(definition.description.length).toBeGreaterThan(0);
    }
  });
});

describe('MagangHub typed error hierarchy', () => {
  it('constructs MagangHubApiError with optional status, endpoint, responseBody, and cause', () => {
    const rootCause = new Error('ECONNRESET');
    const error = new MagangHubApiError('upstream failed', {
      statusCode: 502,
      endpoint: 'listDailyLogs',
      responseBody: { error: 'bad gateway' },
      cause: rootCause,
    });

    expect(error).toBeInstanceOf(Error);
    expect(error).toBeInstanceOf(MagangHubApiError);
    expect(error.name).toBe('MagangHubApiError');
    expect(error.message).toBe('upstream failed');
    expect(error.statusCode).toBe(502);
    expect(error.endpoint).toBe('listDailyLogs');
    expect(error.responseBody).toEqual({ error: 'bad gateway' });
    expect(error.cause).toBe(rootCause);
  });

  it('constructs MagangHubUnauthorizedError as a 401/403 subclass of MagangHubApiError', () => {
    const defaultError = new MagangHubUnauthorizedError();
    expect(defaultError).toBeInstanceOf(Error);
    expect(defaultError).toBeInstanceOf(MagangHubApiError);
    expect(defaultError).toBeInstanceOf(MagangHubUnauthorizedError);
    expect(defaultError.name).toBe('MagangHubUnauthorizedError');
    expect(defaultError.statusCode).toBe(401);

    const forbiddenError = new MagangHubUnauthorizedError('forbidden', {
      statusCode: 403,
      endpoint: 'getProfile',
    });
    expect(forbiddenError).toBeInstanceOf(MagangHubApiError);
    expect(forbiddenError.statusCode).toBe(403);
    expect(forbiddenError.endpoint).toBe('getProfile');
  });

  it('tags MagangHubSsoError with one of the 6 SSO steps', () => {
    const steps: MagangHubSsoStep[] = [
      'init',
      'sso_page',
      'csrf',
      'credentials',
      'redirect',
      'callback',
    ];

    for (const step of steps) {
      const error = new MagangHubSsoError(step, `failed at ${step}`, {
        statusCode: 400,
      });
      expect(error).toBeInstanceOf(Error);
      expect(error).toBeInstanceOf(MagangHubApiError);
      expect(error).toBeInstanceOf(MagangHubSsoError);
      expect(error.name).toBe('MagangHubSsoError');
      expect(error.step).toBe(step);
      expect(error.statusCode).toBe(400);
    }
  });

  it('constructs MagangHubTimeoutError as a subclass of MagangHubApiError', () => {
    const error = new MagangHubTimeoutError('request timed out', {
      timeoutMs: 10000,
      endpoint: 'submitAttendanceWithDailyLog',
    });

    expect(error).toBeInstanceOf(Error);
    expect(error).toBeInstanceOf(MagangHubApiError);
    expect(error).toBeInstanceOf(MagangHubTimeoutError);
    expect(error.name).toBe('MagangHubTimeoutError');
    expect(error.timeoutMs).toBe(10000);
    expect(error.endpoint).toBe('submitAttendanceWithDailyLog');
  });

  it('preserves arbitrary messages in error subclasses', () => {
    fc.assert(
      fc.property(
        fc.string(),
        fc.integer({ min: 100, max: 599 }),
        (message, statusCode) => {
          const apiErr = new MagangHubApiError(message, { statusCode });
          expect(apiErr.message).toBe(message);
          expect(apiErr.statusCode).toBe(statusCode);
        }
      )
    );
  });
});

describe('MagangHub DTOs and MagangHubClient interface types', () => {
  it('enforces stateless, multi-user MagangHubClient method signatures', () => {
    expectTypeOf<Parameters<MagangHubClient['login']>>().toEqualTypeOf<
      [MagangHubCredentials]
    >();
    expectTypeOf<ReturnType<MagangHubClient['login']>>().toEqualTypeOf<
      Promise<MagangHubSession>
    >();

    expectTypeOf<Parameters<MagangHubClient['getProfile']>>().toEqualTypeOf<
      [string]
    >();
    expectTypeOf<ReturnType<MagangHubClient['getProfile']>>().toEqualTypeOf<
      Promise<MagangHubProfile>
    >();

    expectTypeOf<Parameters<MagangHubClient['listDailyLogs']>>().toEqualTypeOf<
      [string, MagangHubDailyLogsQuery?]
    >();
    expectTypeOf<ReturnType<MagangHubClient['listDailyLogs']>>().toEqualTypeOf<
      Promise<MagangHubPaginatedResult<MagangHubDailyLog>>
    >();

    expectTypeOf<
      Parameters<MagangHubClient['getAttendances']>
    >().toEqualTypeOf<[string, MagangHubAttendancesQuery?]>();
    expectTypeOf<
      Parameters<MagangHubClient['listAttendances']>
    >().toEqualTypeOf<[string, MagangHubAttendancesQuery?]>();
    expectTypeOf<
      ReturnType<MagangHubClient['listAttendances']>
    >().toEqualTypeOf<Promise<MagangHubPaginatedResult<MagangHubAttendance>>>();

    expectTypeOf<
      Parameters<MagangHubClient['submitAttendanceWithDailyLog']>
    >().toEqualTypeOf<[string, SubmitAttendanceWithDailyLogInput]>();
    expectTypeOf<
      ReturnType<MagangHubClient['submitAttendanceWithDailyLog']>
    >().toEqualTypeOf<Promise<MagangHubAttendance>>();

    expectTypeOf<
      Parameters<MagangHubClient['updateAttendanceWithDailyLog']>
    >().toEqualTypeOf<[string, UpdateAttendanceWithDailyLogInput]>();
    expectTypeOf<
      ReturnType<MagangHubClient['updateAttendanceWithDailyLog']>
    >().toEqualTypeOf<Promise<MagangHubAttendance>>();

    expectTypeOf<
      Parameters<MagangHubClient['updateAttendance']>
    >().toEqualTypeOf<[string, UpdateAttendanceInput]>();
    expectTypeOf<
      ReturnType<MagangHubClient['updateAttendance']>
    >().toEqualTypeOf<Promise<MagangHubAttendance>>();

    expectTypeOf<Parameters<MagangHubClient['getSystemTime']>>().toEqualTypeOf<
      [string]
    >();
    expectTypeOf<ReturnType<MagangHubClient['getSystemTime']>>().toEqualTypeOf<
      Promise<MagangHubSystemTime>
    >();

    expectTypeOf<Parameters<MagangHubClient['listHolidays']>>().toEqualTypeOf<
      [string, MagangHubListQuery?]
    >();
    expectTypeOf<ReturnType<MagangHubClient['listHolidays']>>().toEqualTypeOf<
      Promise<MagangHubPaginatedResult<MagangHubHoliday>>
    >();

    expectTypeOf<
      Parameters<MagangHubClient['findDailyLogByDate']>
    >().toEqualTypeOf<[string, string]>();
    expectTypeOf<
      ReturnType<MagangHubClient['findDailyLogByDate']>
    >().toEqualTypeOf<Promise<MagangHubDailyLog | null>>();

    expectTypeOf<
      Parameters<MagangHubClient['listAllHolidays']>
    >().toEqualTypeOf<[string]>();
    expectTypeOf<
      ReturnType<MagangHubClient['listAllHolidays']>
    >().toEqualTypeOf<Promise<MagangHubHoliday[]>>();
  });

  it('models attendance statuses and preserves review, leave, and coordinate fields', () => {
    expectTypeOf<MagangHubAttendance['status']>().toEqualTypeOf<string>();
    expectTypeOf<Extract<MagangHubAttendanceStatus, 'ON_LEAVE'>>().toEqualTypeOf<
      'ON_LEAVE'
    >();
    expectTypeOf<MagangHubAttendance['approvalStatus']>().toEqualTypeOf<
      string | null
    >();
    expectTypeOf<MagangHubAttendance['createdAt']>().toEqualTypeOf<
      string | null
    >();
    expectTypeOf<MagangHubAttendance['reviewedAt']>().toEqualTypeOf<
      string | null
    >();
    expectTypeOf<MagangHubAttendance['leaveReason']>().toEqualTypeOf<
      string | null
    >();
    expectTypeOf<MagangHubAttendance['latitude']>().toEqualTypeOf<
      number | null
    >();
    expectTypeOf<MagangHubAttendance['longitude']>().toEqualTypeOf<
      number | null
    >();
  });

  it('requires raw record on MagangHubProfile and isNational boolean on MagangHubHoliday', () => {
    expectTypeOf<MagangHubProfile['raw']>().toEqualTypeOf<
      Record<string, unknown>
    >();
    expectTypeOf<MagangHubHoliday['isNational']>().toEqualTypeOf<boolean>();
  });
});
