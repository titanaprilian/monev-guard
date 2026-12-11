import { createHmac } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import type { DbClient } from '@repo/db';
import type { AttendanceService } from '../../../src/modules/attendances';
import { attendanceRoutes } from '../../../src/modules/attendances/http';

const USER = {
  id: 'u-user',
  name: 'User',
  email: 'user@example.com',
  role: 'user' as const,
  createdAt: new Date('2026-01-01T00:00:00.000Z'),
};
const ADMIN = { ...USER, id: 'u-admin', role: 'admin' as const };

function signToken(sub: string, role: 'admin' | 'user'): string {
  const secret =
    process.env.JWT_SECRET || 'test-only-secret-do-not-use-in-production';
  const header = Buffer.from(
    JSON.stringify({ alg: 'HS256', typ: 'JWT' })
  ).toString('base64url');
  const payload = Buffer.from(
    JSON.stringify({ sub, role, exp: Math.floor(Date.now() / 1000) + 900 })
  ).toString('base64url');
  const signature = createHmac('sha256', secret)
    .update(`${header}.${payload}`)
    .digest('base64url');
  return `${header}.${payload}.${signature}`;
}

function createDb(user: typeof USER | typeof ADMIN | null): DbClient {
  const where = vi.fn().mockResolvedValue(user ? [user] : []);
  const from = vi.fn().mockReturnValue({ where });
  return { select: vi.fn().mockReturnValue({ from }) } as unknown as DbClient;
}

function createService(): AttendanceService {
  return {
    getTodayStatus: vi.fn().mockResolvedValue({
      status: 'not_yet_absent',
      date: '2026-12-11',
      clockInTime: '08:00',
    }),
    listRange: vi.fn().mockResolvedValue([]),
  };
}

describe('attendance routes', () => {
  it('returns the user’s today status in the success envelope', async () => {
    const attendanceService = createService();
    const app = attendanceRoutes({
      db: createDb(USER),
      attendanceService,
    });

    const response = await app.handle(
      new Request('http://localhost/attendances/today', {
        headers: { Authorization: `Bearer ${signToken(USER.id, USER.role)}` },
      })
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      data: {
        status: 'not_yet_absent',
        date: '2026-12-11',
        clockInTime: '08:00',
      },
    });
    expect(attendanceService.getTodayStatus).toHaveBeenCalledWith(USER.id);
  });

  it('passes date-range query parameters to the service', async () => {
    const attendanceService = createService();
    const app = attendanceRoutes({
      db: createDb(USER),
      attendanceService,
    });

    const response = await app.handle(
      new Request(
        `http://localhost/attendances?startDate=2026-12-01&endDate=2026-12-31`,
        {
          headers: { Authorization: `Bearer ${signToken(USER.id, USER.role)}` },
        }
      )
    );

    expect(response.status).toBe(200);
    expect(attendanceService.listRange).toHaveBeenCalledWith(USER.id, {
      startDate: '2026-12-01',
      endDate: '2026-12-31',
    });
  });

  it.each([
    ['anonymous caller', null, 401],
    ['admin caller', ADMIN, 403],
  ])(
    'denies %s from user-only attendance endpoints',
    async (_label, user, status) => {
      const attendanceService = createService();
      const app = attendanceRoutes({
        db: createDb(user),
        attendanceService,
      });
      const headers = user
        ? { Authorization: `Bearer ${signToken(user.id, user.role)}` }
        : undefined;

      const response = await app.handle(
        new Request('http://localhost/attendances/today', { headers })
      );

      expect(response.status).toBe(status);
      expect(attendanceService.getTodayStatus).not.toHaveBeenCalled();
    }
  );
});
