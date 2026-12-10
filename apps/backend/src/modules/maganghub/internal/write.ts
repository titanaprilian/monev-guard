import { MAGANGHUB_ENDPOINTS, type MagangHubAttendance } from '@repo/contracts';
import { requestMonev, type ResolvedMagangHubConfig } from './http-transport';
import { normalizeAttendanceResponse } from './normalizers';

export interface SubmitAttendanceDailyLogParams {
  date: string;
  status?: 'PRESENT';
  latitude: number;
  longitude: number;
  location: string;
  activityLog: string;
  lessonLearned: string;
  obstacles: string;
}

export interface UpdateAttendanceDailyLogParams {
  approvalStatus: string;
  dailyLogState: string;
  reviewerNotes?: string | null;
}

export interface UpdateAttendanceParams {
  approvalStatus: string;
  reviewerNotes?: string | null;
}

export async function submitAttendanceWithDailyLogRequest(
  config: ResolvedMagangHubConfig,
  accessToken: string,
  input: SubmitAttendanceDailyLogParams
): Promise<MagangHubAttendance> {
  const payload = await requestMonev<unknown>(
    config,
    MAGANGHUB_ENDPOINTS.submitAttendanceWithDailyLog,
    {
      accessToken,
      body: {
        date: input.date,
        status: input.status ?? 'PRESENT',
        latitude: input.latitude,
        longitude: input.longitude,
        location: input.location,
        activity_log: input.activityLog,
        lesson_learned: input.lessonLearned,
        obstacles: input.obstacles,
      },
    }
  );
  return normalizeAttendanceResponse(payload);
}

export async function updateAttendanceWithDailyLogRequest(
  config: ResolvedMagangHubConfig,
  accessToken: string,
  attendanceId: string,
  input: UpdateAttendanceDailyLogParams
): Promise<MagangHubAttendance> {
  const payload = await requestMonev<unknown>(
    config,
    MAGANGHUB_ENDPOINTS.updateAttendanceWithDailyLog,
    {
      accessToken,
      pathParams: { id: attendanceId },
      body: {
        approval_status: input.approvalStatus,
        daily_log_state: input.dailyLogState,
        ...(input.reviewerNotes !== undefined
          ? { reviewer_notes: input.reviewerNotes }
          : {}),
      },
    }
  );
  return normalizeAttendanceResponse(payload);
}

export async function updateAttendanceRequest(
  config: ResolvedMagangHubConfig,
  accessToken: string,
  attendanceId: string,
  input: UpdateAttendanceParams
): Promise<MagangHubAttendance> {
  const payload = await requestMonev<unknown>(
    config,
    MAGANGHUB_ENDPOINTS.updateAttendance,
    {
      accessToken,
      pathParams: { id: attendanceId },
      body: {
        approval_status: input.approvalStatus,
        ...(input.reviewerNotes !== undefined
          ? { reviewer_notes: input.reviewerNotes }
          : {}),
      },
    }
  );
  return normalizeAttendanceResponse(payload);
}
