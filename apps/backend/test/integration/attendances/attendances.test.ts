import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type {
  MagangHubAttendance,
  TodayAttendanceStatus,
} from '@repo/contracts';
import type { AttendanceService } from '../../../src/modules/attendances';
import type { App } from '../../utils/app';
import { buildApp, request } from '../../utils/app';
import { authHeaders, registerUser } from '../../utils/auth';

const ATTENDANCE: MagangHubAttendance = {
  id: 'attendance-1',
  date: '2026-12-11',
  status: 'ON_LEAVE',
  createdAt: '2026-12-11T01:00:00.000Z',
  approvalStatus: 'APPROVED',
  reviewedAt: '2026-12-11T02:00:00.000Z',
  leaveReason: 'Medical appointment',
  latitude: -6.2,
  longitude: 106.8,
  checkInTime: null,
  checkOutTime: null,
  notes: null,
  dailyLog: null,
};

const TODAY_STATUS: TodayAttendanceStatus = {
  status: 'already_absent',
  date: ATTENDANCE.date,
  attendance: ATTENDANCE,
  dailyLog: null,
};

const attendanceService: AttendanceService = {
  getTodayStatus: vi.fn().mockResolvedValue(TODAY_STATUS),
  listRange: vi.fn().mockResolvedValue([ATTENDANCE]),
};

let app: App;

beforeAll(async () => {
  app = await buildApp({ attendance: attendanceService });
});

beforeEach(() => {
  vi.clearAllMocks();
});

describe('attendance endpoints', () => {
  it('serves today’s status to a user through the authenticated route', async () => {
    const auth = await registerUser(app);
    const response = await request(app, {
      path: '/attendances/today',
      headers: authHeaders(auth.accessToken),
    });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ data: TODAY_STATUS });
    expect(attendanceService.getTodayStatus).toHaveBeenCalledWith(auth.user.id);
  });

  it('serves the requested live date range without persisting attendance data', async () => {
    const auth = await registerUser(app);
    const response = await request(app, {
      path: '/attendances?startDate=2026-12-01&endDate=2026-12-31',
      headers: authHeaders(auth.accessToken),
    });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ data: [ATTENDANCE] });
    expect(attendanceService.listRange).toHaveBeenCalledWith(auth.user.id, {
      startDate: '2026-12-01',
      endDate: '2026-12-31',
    });
  });

  it('rejects admins and anonymous callers', async () => {
    const admin = await registerUser(app, { role: 'admin' });
    const forbidden = await request(app, {
      path: '/attendances/today',
      headers: authHeaders(admin.accessToken),
    });
    const anonymous = await request(app, { path: '/attendances/today' });

    expect(forbidden.status).toBe(403);
    expect(anonymous.status).toBe(401);
  });
});
