import {
  MagangHubApiError,
  SiapkerjaNotConnectedError,
  type GuardConfig,
  type MagangHubAttendance,
  type MagangHubClient,
  type MagangHubDailyLog,
  type MagangHubHoliday,
  type TodayAttendanceStatus,
  type Weekday,
  type GuardService,
} from '@repo/contracts';
import type { SiapkerjaMonevAccessProvider } from '../../siapkerja';

const ATTENDANCE_PAGE_SIZE = 100;
const JAKARTA_TIME_ZONE = 'Asia/Jakarta';

const WEEKDAY_BY_NAME: Record<string, Weekday> = {
  Monday: 'monday',
  Tuesday: 'tuesday',
  Wednesday: 'wednesday',
  Thursday: 'thursday',
  Friday: 'friday',
  Saturday: 'saturday',
  Sunday: 'sunday',
};

export interface AttendanceDateRange {
  startDate: string;
  endDate: string;
}

export interface AttendanceService {
  getTodayStatus(userId: string): Promise<TodayAttendanceStatus>;
  listRange(
    userId: string,
    range: AttendanceDateRange
  ): Promise<MagangHubAttendance[]>;
}

export interface AttendanceServiceDeps {
  guard: Pick<GuardService, 'getConfig'>;
  magangHub: Pick<
    MagangHubClient,
    'getAttendances' | 'getSystemTime' | 'listDailyLogs' | 'listAllHolidays'
  >;
  siapkerja: SiapkerjaMonevAccessProvider;
  now?: () => Date;
}

export class InvalidAttendanceDateRangeError extends Error {
  constructor(
    message = 'attendance date range must use valid YYYY-MM-DD dates'
  ) {
    super(message);
    this.name = 'InvalidAttendanceDateRangeError';
  }
}

export class AttendanceNotConfiguredError extends Error {
  constructor(
    message = 'complete your SiapKerja profile before viewing attendance'
  ) {
    super(message);
    this.name = 'AttendanceNotConfiguredError';
  }
}

export class AttendanceUpstreamError extends Error {
  constructor(
    message = 'Monev attendance service is unavailable',
    options?: { cause?: unknown }
  ) {
    super(message, options);
    this.name = 'AttendanceUpstreamError';
  }
}

function jakartaDateNow(at: Date): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: JAKARTA_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(at);
  const values = Object.fromEntries(
    parts.map(({ type, value }) => [type, value])
  );
  return `${values.year}-${values.month}-${values.day}`;
}

function isValidDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return (
    Number.isFinite(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === value
  );
}

function validateDateRange(range: AttendanceDateRange): void {
  if (!isValidDate(range.startDate) || !isValidDate(range.endDate)) {
    throw new InvalidAttendanceDateRangeError();
  }
  if (range.startDate > range.endDate) {
    throw new InvalidAttendanceDateRangeError(
      'attendance startDate must be on or before endDate'
    );
  }
}

function weekdayForDate(date: string): Weekday {
  const weekdayName = new Intl.DateTimeFormat('en-US', {
    timeZone: JAKARTA_TIME_ZONE,
    weekday: 'long',
  }).format(new Date(`${date}T12:00:00+07:00`));
  return WEEKDAY_BY_NAME[weekdayName] ?? 'monday';
}

function monthStartDates(range: AttendanceDateRange): string[] {
  const dates: string[] = [];
  let year = Number(range.startDate.slice(0, 4));
  let month = Number(range.startDate.slice(5, 7));
  const endYear = Number(range.endDate.slice(0, 4));
  const endMonth = Number(range.endDate.slice(5, 7));
  while (year < endYear || (year === endYear && month <= endMonth)) {
    dates.push(`${year}-${String(month).padStart(2, '0')}-01`);
    month += 1;
    if (month > 12) {
      month = 1;
      year += 1;
    }
  }
  return dates;
}

function dedupeDailyLogs(
  dailyLogs: readonly MagangHubDailyLog[]
): MagangHubDailyLog[] {
  const seen = new Set<string>();
  return dailyLogs.filter((log) => {
    const key = log.id
      ? `id:${log.id}`
      : `log:${log.date}\0${log.attendanceId ?? ''}\0${log.activity}`;
    if (seen.has(key)) {
      return false;
    }
    seen.add(key);
    return true;
  });
}

function findDailyLog(
  attendance: MagangHubAttendance,
  dailyLogs: readonly MagangHubDailyLog[]
): MagangHubDailyLog | null {
  return (
    attendance.dailyLog ??
    dailyLogs.find((log) => log.attendanceId === attendance.id) ??
    dailyLogs.find((log) => log.date === attendance.date) ??
    null
  );
}

function resolveStatus(input: {
  date: string;
  config: GuardConfig;
  attendance: MagangHubAttendance | undefined;
  dailyLog: MagangHubDailyLog | null;
  holidays: readonly MagangHubHoliday[];
}): TodayAttendanceStatus {
  const { date, config, attendance, dailyLog, holidays } = input;
  if (attendance) {
    return { status: 'already_absent', date, attendance, dailyLog };
  }

  const weekday = weekdayForDate(date);
  if (config.offDays.includes(weekday)) {
    return { status: 'off_day', date, weekday };
  }

  const holiday = holidays.find(
    (item) => item.isNational && item.date === date
  );
  if (holiday) {
    return { status: 'holiday', date, holiday };
  }

  return { status: 'not_yet_absent', date, clockInTime: config.clockInTime };
}

export function createAttendanceService(
  deps: AttendanceServiceDeps
): AttendanceService {
  const now = deps.now ?? (() => new Date());
  return {
    async getTodayStatus(userId) {
      let date = jakartaDateNow(now());
      try {
        const config = await deps.guard.getConfig(userId);
        return await deps.siapkerja.withMonevAccess(userId, async (access) => {
          if (access.kind === 'unconfigured') {
            return {
              status: 'unconfigured',
              date,
              reason: 'participant_id_missing',
            };
          }

          const systemTime = await deps.magangHub.getSystemTime(
            access.accessToken
          );
          if (!isValidDate(systemTime.date)) {
            throw new InvalidAttendanceDateRangeError(
              'Monev returned an invalid current date'
            );
          }
          date = systemTime.date;

          const [attendanceResult, holidays] = await Promise.all([
            deps.magangHub.getAttendances(access.accessToken, {
              participantId: access.participantId,
              startDate: date,
              endDate: date,
              limit: ATTENDANCE_PAGE_SIZE,
            }),
            config.skipNationalHolidays
              ? deps.magangHub.listAllHolidays(access.accessToken)
              : Promise.resolve([]),
          ]);
          const attendance = attendanceResult.items.find(
            (item) => item.date === date
          );
          const dailyLogs =
            attendance && !attendance.dailyLog
              ? await deps.magangHub.listDailyLogs(access.accessToken, {
                  participantId: access.participantId,
                  date,
                  limit: ATTENDANCE_PAGE_SIZE,
                })
              : null;
          const dailyLog = attendance
            ? findDailyLog(attendance, dailyLogs?.items ?? [])
            : null;

          return resolveStatus({
            date,
            config,
            attendance,
            dailyLog,
            holidays,
          });
        });
      } catch (error) {
        if (error instanceof SiapkerjaNotConnectedError) {
          return {
            status: 'unconfigured',
            date,
            reason: 'siapkerja_not_connected',
          };
        }
        return {
          status: 'error',
          date,
          message: 'Could not load today’s attendance. Refresh to try again.',
        };
      }
    },

    async listRange(userId, range) {
      validateDateRange(range);
      return deps.siapkerja.withMonevAccess(userId, async (access) => {
        if (access.kind === 'unconfigured') {
          throw new AttendanceNotConfiguredError();
        }
        try {
          const [result, ...dailyLogResults] = await Promise.all([
            deps.magangHub.getAttendances(access.accessToken, {
              participantId: access.participantId,
              startDate: range.startDate,
              endDate: range.endDate,
              limit: ATTENDANCE_PAGE_SIZE,
            }),
            ...monthStartDates(range).map((date) =>
              deps.magangHub.listDailyLogs(access.accessToken, {
                participantId: access.participantId,
                date,
                limit: ATTENDANCE_PAGE_SIZE,
              })
            ),
          ]);
          const dailyLogs = dedupeDailyLogs(
            dailyLogResults.flatMap((entry) => entry.items)
          );
          return result.items.map((attendance) => ({
            ...attendance,
            dailyLog: findDailyLog(attendance, dailyLogs),
          }));
        } catch (error) {
          if (error instanceof MagangHubApiError) {
            throw new AttendanceUpstreamError(undefined, { cause: error });
          }
          throw error;
        }
      });
    },
  };
}
