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
    const recorded: RecordedRequest = {
      url,
      method: init?.method ?? 'GET',
      headers: new Headers(init?.headers),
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

describe('MagangHubClient — Monev Read Endpoints & Pagination Helpers', () => {
  it('sends all required Monev headers on authenticated read requests', async () => {
    const { mockFetch, requests } = createMockFetch(() =>
      jsonResponse({
        data: {
          datetime: '2026-12-10T10:15:30+07:00',
          timezone: 'Asia/Jakarta',
        },
      })
    );

    const client = createMagangHubClient({
      fetch: mockFetch,
      webOrigin: 'https://monev.maganghub.kemnaker.go.id',
    });

    await client.getSystemTime('tok-abc-123');

    expect(requests).toHaveLength(1);
    const req = reqAt(requests, 0);
    expect(req.method).toBe('GET');
    expect(req.url).toBe(`${MAGANGHUB_DEFAULT_URLS.monevApi}/system/time`);
    expect(req.headers.get('authorization')).toBe('Bearer tok-abc-123');
    expect(req.headers.get('origin')).toBe(
      'https://monev.maganghub.kemnaker.go.id'
    );
    expect(req.headers.get('referer')).toBe(
      'https://monev.maganghub.kemnaker.go.id/'
    );
    expect(req.headers.get('accept')).toBe('application/json');
    expect(req.headers.get('accept-language')).toBeTruthy();
    expect(req.headers.get('user-agent')).toMatch(/Mozilla\/5\.0/);
  });

  describe('getProfile', () => {
    it('normalizes fallback keys, resolves relative photoUrl against webOrigin, and preserves raw', async () => {
      const rawUser = {
        user_id: 42,
        nama: 'Budi Santoso',
        email: 'budi@example.com',
        no_hp: '081234567890',
        nim: '21012345',
        avatar: '/storage/photos/budi.jpg',
        active_internship: {
          program_name: 'Magang Nasional Batch 2',
          mitra: { name: 'PT Nusantara Digital' },
          mentor: { name: 'Siti Aminah' },
        },
      };

      const { mockFetch, requests } = createMockFetch(() =>
        jsonResponse({ data: rawUser })
      );

      const client = createMagangHubClient({
        fetch: mockFetch,
        webOrigin: 'https://monev.example.go.id',
      });

      const profile = await client.getProfile('token-1');

      expect(reqAt(requests, 0).url).toBe(
        `${MAGANGHUB_DEFAULT_URLS.monevApi}/users/me`
      );
      expect(profile).toEqual({
        id: '42',
        name: 'Budi Santoso',
        email: 'budi@example.com',
        phone: '081234567890',
        nim: '21012345',
        nik: null,
        photoUrl: 'https://monev.example.go.id/storage/photos/budi.jpg',
        programName: 'Magang Nasional Batch 2',
        companyName: 'PT Nusantara Digital',
        mentorName: 'Siti Aminah',
        raw: rawUser,
      });
    });

    it('supports internships[0], picture/image fallbacks, and preserves absolute photoUrl', async () => {
      const rawPayload = {
        id: 'u-99',
        full_name: 'Ani Wijaya',
        email: null,
        phone_number: '+628111222333',
        picture: 'https://cdn.example.com/ani.png',
        internships: [
          {
            nama_program: 'MSIB',
            company: { name: 'CV Karya Mandiri' },
            supervisor_name: 'Pak Joko',
          },
        ],
      };

      const { mockFetch } = createMockFetch(() => jsonResponse(rawPayload));
      const client = createMagangHubClient({ fetch: mockFetch });

      const profile = await client.getProfile('token-2');
      expect(profile.name).toBe('Ani Wijaya');
      expect(profile.phone).toBe('+628111222333');
      expect(profile.photoUrl).toBe('https://cdn.example.com/ani.png');
      expect(profile.companyName).toBe('CV Karya Mandiri');
      expect(profile.programName).toBe('MSIB');
      expect(profile.mentorName).toBe('Pak Joko');
      expect(profile.raw).toEqual(rawPayload);
    });
  });

  describe('getDailyLogs & findDailyLogByDate', () => {
    it('passes limit, participantId, date, and page query params and normalizes items + meta', async () => {
      const { mockFetch, requests } = createMockFetch(() =>
        jsonResponse({
          data: [
            {
              id: 101,
              log_date: '2026-12-09',
              kegiatan: 'Build API endpoints',
              status: 'APPROVED',
              attendance_id: 'att-1',
              created_at: '2026-12-09T17:00:00Z',
              updated_at: '2026-12-09T18:00:00Z',
            },
          ],
          meta: {
            current_page: 2,
            per_page: 15,
            total: 31,
            last_page: 3,
          },
        })
      );

      const client = createMagangHubClient({ fetch: mockFetch });
      const result = await client.getDailyLogs('token-logs', {
        page: 2,
        limit: 15,
        participantId: 'part-7',
        date: '2026-12-09',
      });

      const url = new URL(reqAt(requests, 0).url);
      expect(url.pathname).toBe('/api/v1/daily-logs');
      expect(url.searchParams.get('page')).toBe('2');
      expect(url.searchParams.get('limit')).toBe('15');
      expect(url.searchParams.get('participant_id')).toBe('part-7');
      expect(url.searchParams.get('date')).toBe('2026-12-09');

      expect(result.items).toEqual([
        {
          id: '101',
          date: '2026-12-09',
          activity: 'Build API endpoints',
          lessonLearned: null,
          obstacles: null,
          status: 'APPROVED',
          attendanceId: 'att-1',
          reviewedAt: null,
          createdAt: '2026-12-09T17:00:00Z',
          updatedAt: '2026-12-09T18:00:00Z',
        },
      ]);
      expect(result.meta).toEqual({
        page: 2,
        limit: 15,
        total: 31,
        totalPages: 3,
      });
    });

    it('normalizes snake_case and camelCase daily-log fields', async () => {
      const { mockFetch } = createMockFetch(() =>
        jsonResponse({
          data: [
            {
              id: '201',
              date: '2026-12-09',
              activity_log: 'Built the API',
              lesson_learned: 'Snake_case payloads are real',
              obstacles: 'Upstream renamed fields',
              state: 'APPROVED',
              reviewed_at: '2026-12-10T09:00:00Z',
              attendance_id: 'att-9',
            },
            {
              id: '202',
              date: '2026-12-10',
              activityLog: 'Wrote tests',
              lessonLearned: 'Red first',
              obstacle: 'None',
              state: 'SUBMITTED',
              reviewedAt: '2026-12-11T09:00:00Z',
            },
            {
              id: '203',
              date: '2026-12-11',
              activity: 'Reviewed code',
              kendala: 'Waiting on mentor',
            },
          ],
          meta: { page: 1, limit: 100, total: 3, total_pages: 1 },
        })
      );

      const client = createMagangHubClient({ fetch: mockFetch });
      const result = await client.getDailyLogs('token-logs', { limit: 100 });

      expect(result.items).toEqual([
        {
          id: '201',
          date: '2026-12-09',
          activity: 'Built the API',
          lessonLearned: 'Snake_case payloads are real',
          obstacles: 'Upstream renamed fields',
          status: 'APPROVED',
          attendanceId: 'att-9',
          reviewedAt: '2026-12-10T09:00:00Z',
          createdAt: null,
          updatedAt: null,
        },
        {
          id: '202',
          date: '2026-12-10',
          activity: 'Wrote tests',
          lessonLearned: 'Red first',
          obstacles: 'None',
          status: 'SUBMITTED',
          attendanceId: null,
          reviewedAt: '2026-12-11T09:00:00Z',
          createdAt: null,
          updatedAt: null,
        },
        {
          id: '203',
          date: '2026-12-11',
          activity: 'Reviewed code',
          lessonLearned: null,
          obstacles: 'Waiting on mentor',
          status: null,
          attendanceId: null,
          reviewedAt: null,
          createdAt: null,
          updatedAt: null,
        },
      ]);
    });

    it('findDailyLogByDate paginates until matching row.date === date', async () => {
      const { mockFetch, requests } = createMockFetch((req) => {
        const page = Number(new URL(req.url).searchParams.get('page') ?? '1');
        if (page === 1) {
          return jsonResponse({
            data: [
              { id: '1', date: '2026-12-10', activity: 'Day 10' },
              { id: '2', date: '2026-12-09', activity: 'Day 9' },
            ],
            meta: { page: 1, limit: 2, total: 4, total_pages: 2 },
          });
        }
        return jsonResponse({
          data: [
            { id: '3', date: '2026-12-08', activity: 'Day 8' },
            { id: '4', date: '2026-12-07', activity: 'Day 7' },
          ],
          meta: { page: 2, limit: 2, total: 4, total_pages: 2 },
        });
      });

      const client = createMagangHubClient({ fetch: mockFetch });
      const found = await client.findDailyLogByDate('token-logs', '2026-12-08');

      expect(requests).toHaveLength(2);
      expect(found).toEqual({
        id: '3',
        date: '2026-12-08',
        activity: 'Day 8',
        lessonLearned: null,
        obstacles: null,
        status: null,
        attendanceId: null,
        reviewedAt: null,
        createdAt: null,
        updatedAt: null,
      });
    });

    it('findDailyLogByDate stops safely on empty page, repeated page IDs, or reaching total', async () => {
      // Case 1: Empty page on page 2
      const emptyMock = createMockFetch((req) => {
        const page = Number(new URL(req.url).searchParams.get('page') ?? '1');
        if (page === 1) {
          return jsonResponse({
            data: [{ id: '1', date: '2026-12-10', activity: 'Day 10' }],
            meta: { page: 1, limit: 1, total: 5, total_pages: 5 },
          });
        }
        return jsonResponse({
          data: [],
          meta: { page: 2, limit: 1, total: 5, total_pages: 5 },
        });
      });
      const clientEmpty = createMagangHubClient({ fetch: emptyMock.mockFetch });
      expect(
        await clientEmpty.findDailyLogByDate('tok', '2026-01-01')
      ).toBeNull();
      expect(emptyMock.requests).toHaveLength(2);

      // Case 2: Repeated page IDs (upstream ignores ?page= and returns same IDs)
      const repeatMock = createMockFetch(() =>
        jsonResponse({
          data: [{ id: 'same-1', date: '2026-12-10', activity: 'Same' }],
          meta: { page: 1, limit: 1, total: 100, total_pages: 100 },
        })
      );
      const clientRepeat = createMagangHubClient({
        fetch: repeatMock.mockFetch,
      });
      expect(
        await clientRepeat.findDailyLogByDate('tok', '2026-01-01')
      ).toBeNull();
      expect(repeatMock.requests).toHaveLength(2);

      // Case 3: Reaching total
      const totalMock = createMockFetch(() =>
        jsonResponse({
          data: [{ id: 'only-1', date: '2026-12-10', activity: 'Only' }],
          meta: { page: 1, limit: 10, total: 1, total_pages: 1 },
        })
      );
      const clientTotal = createMagangHubClient({ fetch: totalMock.mockFetch });
      expect(
        await clientTotal.findDailyLogByDate('tok', '2026-01-01')
      ).toBeNull();
      expect(totalMock.requests).toHaveLength(1);
    });
  });

  describe('getAttendances', () => {
    it('passes participantId, startDate, and endDate query params and normalizes records', async () => {
      const { mockFetch, requests } = createMockFetch(() =>
        jsonResponse({
          data: [
            {
              id: 55,
              attendance_date: '2026-12-10',
              status: 'PRESENT',
              check_in_time: '08:01:00',
              check_out_time: '17:02:00',
              created_at: '2026-12-10T01:01:00.000Z',
              approval_status: 'SUBMITTED',
              reviewed_at: null,
              leave_reason: 'Medical appointment',
              latitude: '-6.2',
              longitude: 106.8,
              notes: 'On time',
              daily_log: {
                id: 101,
                date: '2026-12-10',
                activity: 'Testing',
              },
            },
          ],
          meta: { page: 1, limit: 20, total: 1, total_pages: 1 },
        })
      );

      const client = createMagangHubClient({ fetch: mockFetch });
      const res = await client.getAttendances('tok-att', {
        participantId: 'p-12',
        startDate: '2026-12-01',
        endDate: '2026-12-10',
      });

      const url = new URL(reqAt(requests, 0).url);
      expect(url.pathname).toBe('/api/v1/attendances');
      expect(url.searchParams.get('participant_id')).toBe('p-12');
      expect(url.searchParams.get('start_date')).toBe('2026-12-01');
      expect(url.searchParams.get('end_date')).toBe('2026-12-10');

      expect(res.items[0]).toEqual({
        id: '55',
        date: '2026-12-10',
        status: 'PRESENT',
        checkInTime: '08:01:00',
        checkOutTime: '17:02:00',
        createdAt: '2026-12-10T01:01:00.000Z',
        approvalStatus: 'SUBMITTED',
        reviewedAt: null,
        leaveReason: 'Medical appointment',
        latitude: -6.2,
        longitude: 106.8,
        notes: 'On time',
        dailyLog: {
          id: '101',
          date: '2026-12-10',
          activity: 'Testing',
          lessonLearned: null,
          obstacles: null,
          status: null,
          attendanceId: null,
          reviewedAt: null,
          createdAt: null,
          updatedAt: null,
        },
      });
    });

    it('preserves ON_LEAVE and all upstream review and location fields', async () => {
      const { mockFetch } = createMockFetch(() =>
        jsonResponse({
          data: [
            {
              id: 56,
              date: '2026-12-11',
              status: 'ON_LEAVE',
              approval_status: 'APPROVED',
              created_at: '2026-12-11T01:00:00.000Z',
              reviewed_at: '2026-12-11T02:00:00.000Z',
              leave_reason: 'Family matter',
              latitude: -6.2,
              longitude: '106.8',
            },
          ],
          meta: { page: 1, limit: 20, total: 1, total_pages: 1 },
        })
      );
      const client = createMagangHubClient({ fetch: mockFetch });

      const result = await client.getAttendances('token', {
        startDate: '2026-12-11',
        endDate: '2026-12-11',
      });

      expect(result.items[0]).toMatchObject({
        status: 'ON_LEAVE',
        approvalStatus: 'APPROVED',
        createdAt: '2026-12-11T01:00:00.000Z',
        reviewedAt: '2026-12-11T02:00:00.000Z',
        leaveReason: 'Family matter',
        latitude: -6.2,
        longitude: 106.8,
      });
    });
  });

  describe('getSystemTime', () => {
    it('normalizes Kemnaker server datetime, timezone, and date', async () => {
      const { mockFetch, requests } = createMockFetch(() =>
        jsonResponse({
          data: {
            datetime: '2026-12-10T09:30:00+07:00',
            timezone: 'Asia/Jakarta',
          },
        })
      );

      const client = createMagangHubClient({ fetch: mockFetch });
      const time = await client.getSystemTime('tok-time');

      expect(reqAt(requests, 0).url).toBe(
        `${MAGANGHUB_DEFAULT_URLS.monevApi}/system/time`
      );
      expect(time).toEqual({
        serverTime: '2026-12-10T09:30:00+07:00',
        datetime: '2026-12-10T09:30:00+07:00',
        timezone: 'Asia/Jakarta',
        date: '2026-12-10',
      });
    });
  });

  describe('getHolidaysPage & listAllHolidays', () => {
    it('derives isNational from (scope || type).toUpperCase() === NATIONAL and defaults limit to 100', async () => {
      const { mockFetch, requests } = createMockFetch(() =>
        jsonResponse({
          data: [
            {
              id: 1,
              date: '2026-12-25',
              name: 'Hari Raya Natal',
              scope: 'national',
            },
            {
              id: 2,
              date: '2026-12-26',
              name: 'Cuti Perusahaan',
              type: 'COMPANY',
            },
          ],
          meta: { page: 1, limit: 100, total: 2, total_pages: 1 },
        })
      );

      const client = createMagangHubClient({ fetch: mockFetch });
      const page = await client.getHolidaysPage('tok-hol');

      const url = new URL(reqAt(requests, 0).url);
      expect(url.pathname).toBe('/api/v1/holidays');
      expect(url.searchParams.get('limit')).toBe('100');
      expect(page.items).toEqual([
        {
          id: '1',
          date: '2026-12-25',
          name: 'Hari Raya Natal',
          type: 'national',
          isNational: true,
        },
        {
          id: '2',
          date: '2026-12-26',
          name: 'Cuti Perusahaan',
          type: 'COMPANY',
          isNational: false,
        },
      ]);
    });

    it('listAllHolidays caps pagination at MAX_PAGES = 20 and stops early on empty page or total', async () => {
      // Stop on reaching total across 2 pages
      const pagedMock = createMockFetch((req) => {
        const page = Number(new URL(req.url).searchParams.get('page') ?? '1');
        if (page === 1) {
          return jsonResponse({
            data: [
              {
                id: '1',
                date: '2026-01-01',
                name: 'New Year',
                type: 'NATIONAL',
              },
            ],
            meta: { page: 1, limit: 1, total: 2, total_pages: 2 },
          });
        }
        return jsonResponse({
          data: [
            {
              id: '2',
              date: '2026-08-17',
              name: 'Independence',
              scope: 'NATIONAL',
            },
          ],
          meta: { page: 2, limit: 1, total: 2, total_pages: 2 },
        });
      });

      const clientPaged = createMagangHubClient({ fetch: pagedMock.mockFetch });
      const all = await clientPaged.listAllHolidays('tok');
      expect(pagedMock.requests).toHaveLength(2);
      expect(all).toHaveLength(2);
      expect(all.map((h) => h.id)).toEqual(['1', '2']);

      // Cap at MAX_PAGES = 20 even if upstream claims more pages
      const capMock = createMockFetch((req) => {
        const page = req.url.split('page=')[1]?.split('&')[0] ?? '1';
        return jsonResponse({
          data: [
            {
              id: `h-${page}`,
              date: '2026-05-01',
              name: `Holiday ${page}`,
              type: 'NATIONAL',
            },
          ],
          meta: { page: Number(page), limit: 1, total: 999, total_pages: 999 },
        });
      });

      const clientCap = createMagangHubClient({ fetch: capMock.mockFetch });
      const capped = await clientCap.listAllHolidays('tok');
      expect(capMock.requests).toHaveLength(20);
      expect(capped).toHaveLength(20);
    });
  });

  describe('Fail-fast error mapping', () => {
    it('maps 401/403 to MagangHubUnauthorizedError, 5xx to MagangHubApiError with rawBody, and aborts to MagangHubTimeoutError with zero retries', async () => {
      const m401 = createMockFetch(() =>
        jsonResponse({ message: 'Unauthorized' }, 401)
      );
      await expect(
        createMagangHubClient({ fetch: m401.mockFetch }).getProfile('bad')
      ).rejects.toBeInstanceOf(MagangHubUnauthorizedError);
      expect(m401.requests).toHaveLength(1);

      const m403 = createMockFetch(() =>
        jsonResponse({ message: 'Forbidden' }, 403)
      );
      await expect(
        createMagangHubClient({ fetch: m403.mockFetch }).getSystemTime('bad')
      ).rejects.toBeInstanceOf(MagangHubUnauthorizedError);
      expect(m403.requests).toHaveLength(1);

      const m502 = createMockFetch(() =>
        jsonResponse({ error: 'Bad Gateway' }, 502)
      );
      let caught502: unknown;
      try {
        await createMagangHubClient({ fetch: m502.mockFetch }).getDailyLogs(
          'tok'
        );
      } catch (err) {
        caught502 = err;
      }
      expect(caught502).toBeInstanceOf(MagangHubApiError);
      const apiErr = caught502 as MagangHubApiError;
      expect(apiErr.statusCode).toBe(502);
      expect(apiErr.endpoint).toBe('listDailyLogs');
      expect(apiErr.rawBody).toEqual({ error: 'Bad Gateway' });
      expect(m502.requests).toHaveLength(1);

      const mTimeout = createMockFetch((_req) => {
        const err = new Error('The operation was aborted');
        err.name = 'AbortError';
        return Promise.reject(err);
      });
      await expect(
        createMagangHubClient({
          fetch: mTimeout.mockFetch,
          timeoutMs: 50,
        }).getAttendances('tok')
      ).rejects.toBeInstanceOf(MagangHubTimeoutError);
      expect(mTimeout.requests).toHaveLength(1);
    });
  });
});
