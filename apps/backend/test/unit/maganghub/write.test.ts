import { describe, expect, it } from 'vitest';
import {
  MAGANGHUB_DEFAULT_URLS,
  MagangHubApiError,
  MagangHubTimeoutError,
  MagangHubUnauthorizedError,
} from '@repo/contracts';
import { createMagangHubClient } from '../../../src/modules/maganghub';

interface RecordedRequest {
  url: string;
  method: string;
  headers: Headers;
  body: unknown;
}

type MockHandler = (
  req: RecordedRequest,
  index: number
) => Response | Promise<Response>;

function createMockFetch(handler: MockHandler) {
  const requests: RecordedRequest[] = [];

  const mockFetch = (async (
    input: string | URL | Request,
    init?: RequestInit
  ): Promise<Response> => {
    const url =
      typeof input === 'string'
        ? input
        : input instanceof URL
          ? input.toString()
          : input.url;
    const rawBody = typeof init?.body === 'string' ? init.body : undefined;
    const body =
      rawBody !== undefined ? (JSON.parse(rawBody) as unknown) : undefined;
    const recorded: RecordedRequest = {
      url,
      method: init?.method ?? 'GET',
      headers: new Headers(init?.headers),
      body,
    };
    const index = requests.length;
    requests.push(recorded);
    return handler(recorded, index);
  }) as typeof fetch;

  return { mockFetch, requests };
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

function reqAt(requests: RecordedRequest[], index: number): RecordedRequest {
  const req = requests[index];
  if (!req) {
    throw new Error(`Expected recorded request at index ${index}`);
  }
  return req;
}

describe('MagangHubClient — Attendance Write Endpoints', () => {
  describe('submitAttendanceWithDailyLog', () => {
    it('sends POST /attendances/with-daily-log with required headers and snake_case payload', async () => {
      const { mockFetch, requests } = createMockFetch(() =>
        jsonResponse(
          {
            data: {
              id: 'att-101',
              date: '2026-12-10',
              status: 'PRESENT',
              check_in_time: '08:02:15',
              daily_log: {
                id: 'log-101',
                date: '2026-12-10',
                activity: 'Implemented attendance write endpoints',
                status: 'SUBMITTED',
              },
            },
          },
          201
        )
      );

      const client = createMagangHubClient({
        fetch: mockFetch,
        webOrigin: 'https://monev.maganghub.kemnaker.go.id',
      });

      const result = await client.submitAttendanceWithDailyLog('tok-write-1', {
        date: '2026-12-10',
        latitude: -6.2088,
        longitude: 106.8456,
        location: 'Jakarta Selatan',
        activityLog: 'Implemented attendance write endpoints',
        lessonLearned: 'Fail-fast semantics prevent duplicate clock-ins',
        obstacles: 'None',
      });

      expect(requests).toHaveLength(1);
      const req = reqAt(requests, 0);
      expect(req.method).toBe('POST');
      expect(req.url).toBe(
        `${MAGANGHUB_DEFAULT_URLS.monevApi}/attendances/with-daily-log`
      );
      expect(req.headers.get('authorization')).toBe('Bearer tok-write-1');
      expect(req.headers.get('origin')).toBe(
        'https://monev.maganghub.kemnaker.go.id'
      );
      expect(req.headers.get('referer')).toBe(
        'https://monev.maganghub.kemnaker.go.id/'
      );
      expect(req.headers.get('accept')).toBe('application/json');
      expect(req.headers.get('content-type')).toBe('application/json');
      expect(req.headers.get('accept-language')).toBeTruthy();
      expect(req.headers.get('user-agent')).toMatch(/Mozilla\/5\.0/);

      expect(req.body).toEqual({
        date: '2026-12-10',
        status: 'PRESENT',
        latitude: -6.2088,
        longitude: 106.8456,
        location: 'Jakarta Selatan',
        activity_log: 'Implemented attendance write endpoints',
        lesson_learned: 'Fail-fast semantics prevent duplicate clock-ins',
        obstacles: 'None',
      });

      expect(result).toEqual({
        id: 'att-101',
        date: '2026-12-10',
        status: 'PRESENT',
        checkInTime: '08:02:15',
        checkOutTime: null,
        createdAt: null,
        approvalStatus: null,
        reviewedAt: null,
        leaveReason: null,
        latitude: null,
        longitude: null,
        notes: null,
        dailyLog: {
          id: 'log-101',
          date: '2026-12-10',
          activity: 'Implemented attendance write endpoints',
          lessonLearned: null,
          obstacles: null,
          status: 'SUBMITTED',
          attendanceId: null,
          reviewedAt: null,
          createdAt: null,
          updatedAt: null,
        },
      });
    });
  });

  describe('updateAttendanceWithDailyLog', () => {
    it('sends PUT /attendances/{id}/with-daily-log with interpolated ID and snake_case payload', async () => {
      const { mockFetch, requests } = createMockFetch(() =>
        jsonResponse({
          data: {
            id: 'att/102',
            date: '2026-12-10',
            status: 'PRESENT',
            notes: 'Please add more detail',
          },
        })
      );

      const client = createMagangHubClient({ fetch: mockFetch });
      const result = await client.updateAttendanceWithDailyLog(
        'tok-write-2',
        'att/102',
        {
          approvalStatus: 'APPROVED',
          dailyLogState: 'NEEDS_REVISION',
          reviewerNotes: 'Please add more detail',
        }
      );

      expect(requests).toHaveLength(1);
      const req = reqAt(requests, 0);
      expect(req.method).toBe('PUT');
      expect(req.url).toBe(
        `${MAGANGHUB_DEFAULT_URLS.monevApi}/attendances/att%2F102/with-daily-log`
      );
      expect(req.headers.get('authorization')).toBe('Bearer tok-write-2');
      expect(req.headers.get('content-type')).toBe('application/json');
      expect(req.body).toEqual({
        approval_status: 'APPROVED',
        daily_log_state: 'NEEDS_REVISION',
        reviewer_notes: 'Please add more detail',
      });

      expect(result.id).toBe('att/102');
      expect(result.status).toBe('PRESENT');
      expect(result.notes).toBe('Please add more detail');
    });

    it('omits reviewer_notes when reviewerNotes is undefined', async () => {
      const { mockFetch, requests } = createMockFetch(() =>
        jsonResponse({
          id: 'att-103',
          date: '2026-12-10',
          status: 'PRESENT',
        })
      );

      const client = createMagangHubClient({ fetch: mockFetch });
      await client.updateAttendanceWithDailyLog('tok-write-3', 'att-103', {
        approvalStatus: 'APPROVED',
        dailyLogState: 'APPROVED',
      });

      expect(requests).toHaveLength(1);
      expect(reqAt(requests, 0).body).toEqual({
        approval_status: 'APPROVED',
        daily_log_state: 'APPROVED',
      });
    });
  });

  describe('updateAttendance', () => {
    it('sends PUT /attendances/{id} with interpolated ID and snake_case payload', async () => {
      const { mockFetch, requests } = createMockFetch(() =>
        jsonResponse({
          data: {
            id: 'att-201',
            date: '2026-12-10',
            status: 'ABSENT',
            notes: 'Unexcused absence',
          },
        })
      );

      const client = createMagangHubClient({ fetch: mockFetch });
      const result = await client.updateAttendance('tok-write-4', 'att-201', {
        approvalStatus: 'ABSENT',
        reviewerNotes: 'Unexcused absence',
      });

      expect(requests).toHaveLength(1);
      const req = reqAt(requests, 0);
      expect(req.method).toBe('PUT');
      expect(req.url).toBe(
        `${MAGANGHUB_DEFAULT_URLS.monevApi}/attendances/att-201`
      );
      expect(req.headers.get('authorization')).toBe('Bearer tok-write-4');
      expect(req.headers.get('content-type')).toBe('application/json');
      expect(req.body).toEqual({
        approval_status: 'ABSENT',
        reviewer_notes: 'Unexcused absence',
      });

      expect(result).toEqual({
        id: 'att-201',
        date: '2026-12-10',
        status: 'ABSENT',
        checkInTime: null,
        checkOutTime: null,
        createdAt: null,
        approvalStatus: null,
        reviewedAt: null,
        leaveReason: null,
        latitude: null,
        longitude: null,
        notes: 'Unexcused absence',
        dailyLog: null,
      });
    });
  });

  describe('fail-fast error mapping and single-attempt guarantee', () => {
    it('maps 401 and 403 to MagangHubUnauthorizedError with single attempt', async () => {
      const m401 = createMockFetch(() =>
        jsonResponse({ message: 'Token expired' }, 401)
      );
      const err401 = await createMagangHubClient({ fetch: m401.mockFetch })
        .submitAttendanceWithDailyLog('bad-token', {
          date: '2026-12-10',
          latitude: -6.2,
          longitude: 106.8,
          location: 'Jakarta',
          activityLog: 'Work',
          lessonLearned: 'Learned',
          obstacles: 'None',
        })
        .catch((e: unknown) => e);

      expect(m401.requests).toHaveLength(1);
      expect(err401).toBeInstanceOf(MagangHubUnauthorizedError);
      expect((err401 as MagangHubUnauthorizedError).statusCode).toBe(401);
      expect((err401 as MagangHubUnauthorizedError).endpoint).toBe(
        'submitAttendanceWithDailyLog'
      );
      expect((err401 as MagangHubUnauthorizedError).rawBody).toEqual({
        message: 'Token expired',
      });

      const m403 = createMockFetch(() =>
        jsonResponse({ message: 'Forbidden' }, 403)
      );
      const err403 = await createMagangHubClient({ fetch: m403.mockFetch })
        .updateAttendance('bad-token', 'att-1', {
          approvalStatus: 'ON_LEAVE',
        })
        .catch((e: unknown) => e);

      expect(m403.requests).toHaveLength(1);
      expect(err403).toBeInstanceOf(MagangHubUnauthorizedError);
      expect((err403 as MagangHubUnauthorizedError).statusCode).toBe(403);
      expect((err403 as MagangHubUnauthorizedError).endpoint).toBe(
        'updateAttendance'
      );
    });

    it('maps 4xx and 5xx responses to MagangHubApiError with zero retries', async () => {
      const m422 = createMockFetch(() =>
        jsonResponse({ errors: { date: ['Already submitted'] } }, 422)
      );
      const err422 = await createMagangHubClient({ fetch: m422.mockFetch })
        .submitAttendanceWithDailyLog('tok', {
          date: '2026-12-10',
          latitude: -6.2,
          longitude: 106.8,
          location: 'Jakarta',
          activityLog: 'Work',
          lessonLearned: 'Learned',
          obstacles: 'None',
        })
        .catch((e: unknown) => e);

      expect(m422.requests).toHaveLength(1);
      expect(err422).toBeInstanceOf(MagangHubApiError);
      expect(err422).not.toBeInstanceOf(MagangHubUnauthorizedError);
      expect((err422 as MagangHubApiError).statusCode).toBe(422);
      expect((err422 as MagangHubApiError).endpoint).toBe(
        'submitAttendanceWithDailyLog'
      );
      expect((err422 as MagangHubApiError).rawBody).toEqual({
        errors: { date: ['Already submitted'] },
      });

      const m500 = createMockFetch(() =>
        jsonResponse({ error: 'Upstream failure' }, 500)
      );
      const err500 = await createMagangHubClient({ fetch: m500.mockFetch })
        .updateAttendanceWithDailyLog('tok', 'att-9', {
          approvalStatus: 'APPROVED',
          dailyLogState: 'APPROVED',
        })
        .catch((e: unknown) => e);

      expect(m500.requests).toHaveLength(1);
      expect(err500).toBeInstanceOf(MagangHubApiError);
      expect((err500 as MagangHubApiError).statusCode).toBe(500);
      expect((err500 as MagangHubApiError).endpoint).toBe(
        'updateAttendanceWithDailyLog'
      );
      expect((err500 as MagangHubApiError).rawBody).toEqual({
        error: 'Upstream failure',
      });
    });

    it('maps aborts/timeouts to MagangHubTimeoutError with zero retries', async () => {
      let attempts = 0;
      const timeoutFetch = ((_input, init) => {
        attempts += 1;
        return new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            const abortError = new Error('The operation was aborted');
            abortError.name = 'AbortError';
            reject(abortError);
          });
        });
      }) as typeof fetch;

      const err = await createMagangHubClient({
        fetch: timeoutFetch,
        timeoutMs: 15,
      })
        .submitAttendanceWithDailyLog('tok', {
          date: '2026-12-10',
          latitude: -6.2,
          longitude: 106.8,
          location: 'Jakarta',
          activityLog: 'Work',
          lessonLearned: 'Learned',
          obstacles: 'None',
        })
        .catch((e: unknown) => e);

      expect(attempts).toBe(1);
      expect(err).toBeInstanceOf(MagangHubTimeoutError);
      expect((err as MagangHubTimeoutError).endpoint).toBe(
        'submitAttendanceWithDailyLog'
      );
    });
  });
});
