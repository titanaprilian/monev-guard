import { beforeEach, describe, expect, it, vi } from 'vitest';
import type {
  GuardConfig,
  MagangHubAttendance,
  MagangHubDailyLog,
  MagangHubHoliday,
} from '@repo/contracts';
import { SiapkerjaNotConnectedError } from '@repo/contracts';
import type { MagangHubBaseClient } from '../../../src/modules/maganghub';
import { createAttendanceService } from '../../../src/modules/attendances/index';
import type { SiapkerjaMonevAccessProvider } from '../../../src/modules/siapkerja';

// Scenario fixtures use a fixed Friday so weekday-based cases stay stable. Only
// the branches that date themselves from the Jakarta wall clock read the real
// date, through jakartaToday().
const TODAY = '2026-12-11';

function jakartaToday(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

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
  const getAttendances = vi.fn().mockResolvedValue({
    items: options.attendanceItems ?? [],
    meta: { page: 1, limit: 100, total: 0, totalPages: 0 },
  });
  const listDailyLogs = vi.fn().mockResolvedValue({
    items: options.dailyLogs ?? [],
    meta: { page: 1, limit: 100, total: 0, totalPages: 0 },
  });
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
      date: jakartaToday(),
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
});
