import { beforeEach, describe, expect, it, vi } from 'vitest';
import type {
  GuardConfig,
  MagangHubAttendance,
  MagangHubDailyLog,
  MagangHubHoliday,
} from '@repo/contracts';
import { MagangHubApiError, SiapkerjaNotConnectedError } from '@repo/contracts';
import type { MagangHubBaseClient } from '../../../src/modules/maganghub';
import {
  AttendanceUpstreamError,
  createAttendanceService,
} from '../../../src/modules/attendances/index';
import type { SiapkerjaMonevAccessProvider } from '../../../src/modules/siapkerja';

const TODAY = '2026-12-11';

const DAILY_LOG: MagangHubDailyLog = {
  id: 'log-1',
  date: TODAY,
  activity: 'Reviewed the project plan',
  status: 'submitted',
  attendanceId: 'attendance-1',
  createdAt: '2026-12-11T02:00:00.000Z',
  updatedAt: null,
};

const ATTENDANCE: MagangHubAttendance = {
  id: 'attendance-1',
  date: TODAY,
  status: 'ON_LEAVE',
  checkInTime: null,
  checkOutTime: null,
  createdAt: '2026-12-11T01:00:00.000Z',
  approvalStatus: 'SUBMITTED',
  reviewedAt: null,
  leaveReason: 'Medical appointment',
  latitude: -6.2,
  longitude: 106.8,
  notes: null,
  dailyLog: null,
};

const HOLIDAY: MagangHubHoliday = {
  id: 'holiday-1',
  date: TODAY,
  name: 'National Day',
  type: 'NATIONAL',
  isNational: true,
};

const GUARD_CONFIG: GuardConfig = {
  autoAbsen: false,
  clockInTime: '17:15',
  offDays: ['saturday', 'sunday'],
  skipNationalHolidays: false,
  location: null,
  latitude: null,
  longitude: null,
  siapkerjaConnected: true,
  locationFromProfile: false,
};

function createHarness(
  options: {
    config?: GuardConfig;
    access?:
      | { kind: 'ready'; accessToken: string; participantId: string }
      | { kind: 'unconfigured' };
    withMonevAccess?: SiapkerjaMonevAccessProvider['withMonevAccess'];
    attendanceItems?: MagangHubAttendance[];
    dailyLogs?: MagangHubDailyLog[];
    dailyLogsByMonth?: Record<string, MagangHubDailyLog[]>;
    dailyLogsError?: Error;
    attendancesError?: Error;
    holidays?: MagangHubHoliday[];
    systemTimeError?: Error;
  } = {}
) {
  const config = options.config ?? GUARD_CONFIG;
  const access = options.access ?? {
    kind: 'ready' as const,
    accessToken: 'short-lived-token',
    participantId: 'participant-42',
  };
  const getSystemTime = vi.fn().mockImplementation(async () => {
    if (options.systemTimeError) throw options.systemTimeError;
    return {
      serverTime: '2026-12-11T08:00:00+07:00',
      datetime: '2026-12-11T08:00:00+07:00',
      timezone: 'Asia/Jakarta',
      date: TODAY,
    };
  });
  const getAttendances = vi.fn().mockImplementation(async () => {
    if (options.attendancesError) throw options.attendancesError;
    return {
      items: options.attendanceItems ?? [],
      meta: { page: 1, limit: 100, total: 0, totalPages: 0 },
    };
  });
  const listDailyLogs = vi.fn().mockImplementation(
    async (
      _token: string,
      query?: { date?: string }
    ): Promise<{
      items: MagangHubDailyLog[];
      meta: { page: number; limit: number; total: number; totalPages: number };
    }> => {
      if (options.dailyLogsError) throw options.dailyLogsError;
      const items =
        (query?.date ? options.dailyLogsByMonth?.[query.date] : undefined) ??
        options.dailyLogs ??
        [];
      return {
        items,
        meta: { page: 1, limit: 100, total: items.length, totalPages: 1 },
      };
    }
  );
  const listAllHolidays = vi.fn().mockResolvedValue(options.holidays ?? []);
  const magangHub = {
    getSystemTime,
    getAttendances,
    listDailyLogs,
    listAllHolidays,
  } as unknown as Pick<
    MagangHubBaseClient,
    'getSystemTime' | 'getAttendances' | 'listDailyLogs' | 'listAllHolidays'
  >;
  const withMonevAccess =
    options.withMonevAccess ??
    vi.fn(
      async (
        _userId: string,
        run: Parameters<SiapkerjaMonevAccessProvider['withMonevAccess']>[1]
      ) => run(access)
    );
  const guard = { getConfig: vi.fn().mockResolvedValue(config) };
  const service = createAttendanceService({
    guard,
    magangHub,
    siapkerja: { withMonevAccess } as SiapkerjaMonevAccessProvider,
    now: () => new Date('2026-12-11T03:00:00.000Z'),
  });

  return {
    service,
    getSystemTime,
    getAttendances,
    listDailyLogs,
    listAllHolidays,
    withMonevAccess,
  };
}

describe('attendance service', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns the upstream attendance and matching daily-log summary for today', async () => {
    const { service, getAttendances, listDailyLogs } = createHarness({
      attendanceItems: [ATTENDANCE],
      dailyLogs: [DAILY_LOG],
    });

    await expect(service.getTodayStatus('user-1')).resolves.toEqual({
      status: 'already_absent',
      date: TODAY,
      attendance: ATTENDANCE,
      dailyLog: DAILY_LOG,
    });
    expect(getAttendances).toHaveBeenCalledWith('short-lived-token', {
      participantId: 'participant-42',
      startDate: TODAY,
      endDate: TODAY,
      limit: 100,
    });
    expect(listDailyLogs).toHaveBeenCalledWith('short-lived-token', {
      participantId: 'participant-42',
      date: TODAY,
      limit: 100,
    });
  });

  it('resolves an off-day before a same-date holiday when there is no attendance', async () => {
    const { service, listAllHolidays } = createHarness({
      config: {
        ...GUARD_CONFIG,
        offDays: ['friday'],
        skipNationalHolidays: true,
      },
      holidays: [HOLIDAY],
    });

    await expect(service.getTodayStatus('user-1')).resolves.toEqual({
      status: 'off_day',
      date: TODAY,
      weekday: 'friday',
    });
    expect(listAllHolidays).toHaveBeenCalledWith('short-lived-token');
  });

  it('returns a national holiday when skipping is enabled and the day is scheduled', async () => {
    const { service } = createHarness({
      config: { ...GUARD_CONFIG, skipNationalHolidays: true },
      holidays: [HOLIDAY],
    });

    await expect(service.getTodayStatus('user-1')).resolves.toEqual({
      status: 'holiday',
      date: TODAY,
      holiday: HOLIDAY,
    });
  });

  it('returns the configured clock-in time when no attendance is recorded', async () => {
    const { service, listAllHolidays } = createHarness();

    await expect(service.getTodayStatus('user-1')).resolves.toEqual({
      status: 'not_yet_absent',
      date: TODAY,
      clockInTime: '17:15',
    });
    expect(listAllHolidays).not.toHaveBeenCalled();
  });

  it('returns unconfigured when the account lacks a participant id', async () => {
    const { service, getSystemTime } = createHarness({
      access: { kind: 'unconfigured' },
    });

    await expect(service.getTodayStatus('user-1')).resolves.toMatchObject({
      status: 'unconfigured',
      date: TODAY,
      reason: 'participant_id_missing',
    });
    expect(getSystemTime).not.toHaveBeenCalled();
  });

  it('returns unconfigured when the user has not linked SiapKerja', async () => {
    const withMonevAccess = vi
      .fn()
      .mockRejectedValue(new SiapkerjaNotConnectedError());
    const { service } = createHarness({ withMonevAccess });

    await expect(service.getTodayStatus('user-1')).resolves.toMatchObject({
      status: 'unconfigured',
      reason: 'siapkerja_not_connected',
    });
  });

  it('turns upstream failures into a recoverable error status', async () => {
    const { service } = createHarness({
      systemTimeError: new Error('private upstream detail'),
    });

    await expect(service.getTodayStatus('user-1')).resolves.toMatchObject({
      status: 'error',
      date: expect.any(String),
      message: expect.any(String),
    });
    await expect(service.getTodayStatus('user-1')).resolves.not.toHaveProperty(
      'message',
      'private upstream detail'
    );
  });

  it('queries the requested date range live and rejects invalid dates', async () => {
    const { service, getAttendances } = createHarness({
      attendanceItems: [ATTENDANCE],
    });

    await expect(
      service.listRange('user-1', {
        startDate: '2026-12-01',
        endDate: '2026-12-31',
      })
    ).resolves.toEqual([ATTENDANCE]);
    expect(getAttendances).toHaveBeenLastCalledWith('short-lived-token', {
      participantId: 'participant-42',
      startDate: '2026-12-01',
      endDate: '2026-12-31',
      limit: 100,
    });
    await expect(
      service.listRange('user-1', {
        startDate: '2026-12-32',
        endDate: '2026-12-01',
      })
    ).rejects.toThrow();
  });

  it('merges daily logs onto a single-month range by attendanceId and date, preserving embedded logs', async () => {
    const byDateLog: MagangHubDailyLog = {
      id: 'log-2',
      date: '2026-12-12',
      activity: 'Matched by date',
      status: null,
      attendanceId: null,
      createdAt: null,
      updatedAt: null,
    };
    const embeddedLog: MagangHubDailyLog = {
      id: 'log-embedded',
      date: '2026-12-13',
      activity: 'Embedded wins',
      status: null,
      attendanceId: 'attendance-3',
      createdAt: null,
      updatedAt: null,
    };
    const competingLog: MagangHubDailyLog = {
      ...embeddedLog,
      id: 'log-competing',
      activity: 'Should not replace embedded',
    };
    const second: MagangHubAttendance = {
      ...ATTENDANCE,
      id: 'attendance-2',
      date: '2026-12-12',
    };
    const third: MagangHubAttendance = {
      ...ATTENDANCE,
      id: 'attendance-3',
      date: '2026-12-13',
      dailyLog: embeddedLog,
    };
    const { service, getAttendances, listDailyLogs } = createHarness({
      attendanceItems: [ATTENDANCE, second, third],
      dailyLogs: [DAILY_LOG, byDateLog, competingLog],
    });

    await expect(
      service.listRange('user-1', {
        startDate: '2026-12-01',
        endDate: '2026-12-31',
      })
    ).resolves.toEqual([
      { ...ATTENDANCE, dailyLog: DAILY_LOG },
      { ...second, dailyLog: byDateLog },
      third,
    ]);
    expect(ATTENDANCE.dailyLog).toBeNull();
    expect(second.dailyLog).toBeNull();
    expect(getAttendances).toHaveBeenCalledWith('short-lived-token', {
      participantId: 'participant-42',
      startDate: '2026-12-01',
      endDate: '2026-12-31',
      limit: 100,
    });
    expect(listDailyLogs).toHaveBeenCalledTimes(1);
    expect(listDailyLogs).toHaveBeenCalledWith('short-lived-token', {
      participantId: 'participant-42',
      date: '2026-12-01',
      limit: 100,
    });
  });

  it('fetches daily logs once per month across a year boundary and merges each month', async () => {
    const novAttendance: MagangHubAttendance = {
      ...ATTENDANCE,
      id: 'attendance-nov',
      date: '2026-11-20',
    };
    const decAttendance: MagangHubAttendance = {
      ...ATTENDANCE,
      id: 'attendance-dec',
      date: '2026-12-25',
    };
    const janAttendance: MagangHubAttendance = {
      ...ATTENDANCE,
      id: 'attendance-jan',
      date: '2027-01-05',
    };
    const novLog: MagangHubDailyLog = {
      id: 'log-nov',
      date: '2026-11-20',
      activity: 'November work',
      attendanceId: 'attendance-nov',
    };
    const decLog: MagangHubDailyLog = {
      id: 'log-dec',
      date: '2026-12-25',
      activity: 'December work',
      attendanceId: null,
    };
    const janLog: MagangHubDailyLog = {
      id: '',
      date: '2027-01-05',
      activity: 'January work',
      attendanceId: 'attendance-jan',
    };
    const { service, listDailyLogs } = createHarness({
      attendanceItems: [novAttendance, decAttendance, janAttendance],
      dailyLogsByMonth: {
        '2026-11-01': [novLog],
        '2026-12-01': [novLog, decLog],
        '2027-01-01': [janLog, { ...janLog }],
      },
    });

    await expect(
      service.listRange('user-1', {
        startDate: '2026-11-15',
        endDate: '2027-01-10',
      })
    ).resolves.toEqual([
      { ...novAttendance, dailyLog: novLog },
      { ...decAttendance, dailyLog: decLog },
      { ...janAttendance, dailyLog: janLog },
    ]);
    expect(listDailyLogs).toHaveBeenCalledTimes(3);
    expect(listDailyLogs).toHaveBeenCalledWith('short-lived-token', {
      participantId: 'participant-42',
      date: '2026-11-01',
      limit: 100,
    });
    expect(listDailyLogs).toHaveBeenCalledWith('short-lived-token', {
      participantId: 'participant-42',
      date: '2026-12-01',
      limit: 100,
    });
    expect(listDailyLogs).toHaveBeenCalledWith('short-lived-token', {
      participantId: 'participant-42',
      date: '2027-01-01',
      limit: 100,
    });
  });

  it('fails closed when daily logs fail upstream', async () => {
    const upstream = new MagangHubApiError('daily logs unavailable', {
      statusCode: 502,
    });
    const { service } = createHarness({
      attendanceItems: [ATTENDANCE],
      dailyLogsError: upstream,
    });

    await expect(
      service.listRange('user-1', {
        startDate: '2026-12-01',
        endDate: '2026-12-31',
      })
    ).rejects.toBeInstanceOf(AttendanceUpstreamError);
  });

  it('fails closed when attendances fail upstream', async () => {
    const upstream = new MagangHubApiError('attendances unavailable', {
      statusCode: 502,
    });
    const { service } = createHarness({ attendancesError: upstream });

    await expect(
      service.listRange('user-1', {
        startDate: '2026-12-01',
        endDate: '2026-12-31',
      })
    ).rejects.toBeInstanceOf(AttendanceUpstreamError);
  });
});
