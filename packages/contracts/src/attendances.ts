import type { Weekday } from './guard';
import type {
  MagangHubAttendance,
  MagangHubDailyLog,
  MagangHubHoliday,
} from './maganghub';

export type TodayAttendanceStatus =
  | {
      status: 'already_absent';
      date: string;
      attendance: MagangHubAttendance;
      dailyLog: MagangHubDailyLog | null;
    }
  | { status: 'not_yet_absent'; date: string; clockInTime: string }
  | { status: 'off_day'; date: string; weekday: Weekday }
  | { status: 'holiday'; date: string; holiday: MagangHubHoliday }
  | {
      status: 'unconfigured';
      date: string;
      reason: 'siapkerja_not_connected' | 'participant_id_missing';
    }
  | { status: 'error'; date: string; message: string };
