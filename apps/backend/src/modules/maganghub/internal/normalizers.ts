import type {
  MagangHubAttendance,
  MagangHubDailyLog,
  MagangHubHoliday,
  MagangHubPaginationMeta,
  MagangHubProfile,
  MagangHubSystemTime,
} from '@repo/contracts';

type JsonRecord = Record<string, unknown>;

function asRecord(value: unknown): JsonRecord | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return null;
  }
  return value as JsonRecord;
}

function toNonEmptyString(value: unknown): string | null {
  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : null;
  }
  if (typeof value === 'number' && Number.isFinite(value)) {
    return String(value);
  }
  return null;
}

function pickString(
  record: JsonRecord | null,
  keys: readonly string[]
): string | null {
  if (!record) {
    return null;
  }
  for (const key of keys) {
    const str = toNonEmptyString(record[key]);
    if (str !== null) {
      return str;
    }
  }
  return null;
}

function pickNumber(
  record: JsonRecord | null,
  keys: readonly string[]
): number | null {
  if (!record) {
    return null;
  }
  for (const key of keys) {
    const value = record[key];
    if (typeof value === 'number' && Number.isFinite(value)) {
      return value;
    }
    if (typeof value === 'string' && value.trim().length > 0) {
      const parsed = Number(value);
      if (Number.isFinite(parsed)) {
        return parsed;
      }
    }
  }
  return null;
}

function unwrapPayloadRecord(payload: unknown): JsonRecord {
  const root = asRecord(payload);
  if (!root) {
    return {};
  }
  return asRecord(root.data) ?? asRecord(root.user) ?? root;
}

function resolvePhotoUrl(
  rawUrl: string | null,
  webOrigin: string
): string | null {
  if (!rawUrl) {
    return null;
  }
  if (/^https?:\/\//i.test(rawUrl)) {
    return rawUrl;
  }
  const base = webOrigin.endsWith('/') ? webOrigin : `${webOrigin}/`;
  return new URL(rawUrl, base).toString();
}

function findInternshipRecord(raw: JsonRecord): JsonRecord | null {
  const direct =
    asRecord(raw.active_internship) ??
    asRecord(raw.activeInternship) ??
    asRecord(raw.internship);
  if (direct) {
    return direct;
  }
  if (Array.isArray(raw.internships) && raw.internships.length > 0) {
    return asRecord(raw.internships[0]);
  }
  return null;
}

function resolveCompanyName(
  raw: JsonRecord,
  internship: JsonRecord | null
): string | null {
  const mitra =
    asRecord(internship?.mitra) ??
    asRecord(internship?.company) ??
    asRecord(raw.mitra) ??
    asRecord(raw.company);
  return (
    pickString(mitra, ['name', 'company_name', 'nama']) ??
    pickString(internship, [
      'company_name',
      'companyName',
      'mitra_name',
      'nama_mitra',
      'nama_perusahaan',
    ]) ??
    pickString(raw, ['company_name', 'companyName', 'mitra_name'])
  );
}

function resolveMentorName(
  raw: JsonRecord,
  internship: JsonRecord | null
): string | null {
  const mentor = asRecord(internship?.mentor) ?? asRecord(raw.mentor);
  return (
    pickString(mentor, ['name', 'full_name', 'nama']) ??
    pickString(internship, [
      'mentor_name',
      'mentorName',
      'supervisor_name',
      'pembimbing',
    ]) ??
    pickString(raw, ['mentor_name', 'mentorName', 'supervisor_name'])
  );
}

export function normalizeProfile(
  payload: unknown,
  webOrigin: string
): MagangHubProfile {
  const raw = unwrapPayloadRecord(payload);
  const internship = findInternshipRecord(raw);
  const program = asRecord(internship?.program);

  const rawPhoto = pickString(raw, [
    'photo_url',
    'photoUrl',
    'photo',
    'avatar',
    'picture',
    'image',
  ]);

  return {
    id: pickString(raw, ['id', 'user_id', 'participant_id']) ?? '',
    name: pickString(raw, ['name', 'full_name', 'fullName', 'nama']) ?? '',
    email: pickString(raw, ['email']),
    phone: pickString(raw, ['phone', 'phone_number', 'phoneNumber', 'no_hp']),
    nim: pickString(raw, ['nim', 'student_id', 'studentId']),
    nik: pickString(raw, ['nik']),
    photoUrl: resolvePhotoUrl(rawPhoto, webOrigin),
    programName:
      pickString(program, ['name', 'program_name']) ??
      pickString(internship, [
        'program_name',
        'programName',
        'nama_program',
        'batch_name',
      ]) ??
      pickString(raw, ['program_name', 'programName']),
    companyName: resolveCompanyName(raw, internship),
    mentorName: resolveMentorName(raw, internship),
    raw,
  };
}

export function normalizeDailyLog(item: unknown): MagangHubDailyLog {
  const record = asRecord(item) ?? {};
  return {
    id: pickString(record, ['id']) ?? '',
    date: pickString(record, ['date', 'log_date', 'logDate', 'tanggal']) ?? '',
    activity:
      pickString(record, [
        'activity',
        'activity_log',
        'activityLog',
        'description',
        'kegiatan',
        'aktivitas',
        'uraian',
      ]) ?? '',
    lessonLearned: pickString(record, ['lesson_learned', 'lessonLearned']),
    obstacles: pickString(record, ['obstacles', 'obstacle', 'kendala']),
    status: pickString(record, ['status', 'state']),
    attendanceId: pickString(record, ['attendance_id', 'attendanceId']),
    reviewedAt: pickString(record, ['reviewed_at', 'reviewedAt']),
    createdAt: pickString(record, ['created_at', 'createdAt']),
    updatedAt: pickString(record, ['updated_at', 'updatedAt']),
  };
}

function normalizeAttendanceStatus(value: string | null): string {
  return value ?? 'ABSENT';
}

export function normalizeAttendance(item: unknown): MagangHubAttendance {
  const record = asRecord(item) ?? {};
  const nestedLog = asRecord(record.daily_log) ?? asRecord(record.dailyLog);

  return {
    id: pickString(record, ['id']) ?? '',
    date:
      pickString(record, [
        'date',
        'attendance_date',
        'attendanceDate',
        'tanggal',
      ]) ?? '',
    status: normalizeAttendanceStatus(pickString(record, ['status'])),
    checkInTime: pickString(record, [
      'check_in_time',
      'checkInTime',
      'clock_in',
    ]),
    checkOutTime: pickString(record, [
      'check_out_time',
      'checkOutTime',
      'clock_out',
    ]),
    createdAt: pickString(record, ['created_at', 'createdAt']),
    approvalStatus: pickString(record, ['approval_status', 'approvalStatus']),
    reviewedAt: pickString(record, ['reviewed_at', 'reviewedAt']),
    leaveReason: pickString(record, ['leave_reason', 'leaveReason']),
    latitude: pickNumber(record, ['latitude']),
    longitude: pickNumber(record, ['longitude']),
    notes: pickString(record, ['notes', 'note', 'catatan', 'keterangan']),
    dailyLog: nestedLog ? normalizeDailyLog(nestedLog) : null,
  };
}

export function normalizeAttendanceResponse(
  payload: unknown
): MagangHubAttendance {
  return normalizeAttendance(unwrapPayloadRecord(payload));
}

export function normalizeSystemTime(payload: unknown): MagangHubSystemTime {
  const record = unwrapPayloadRecord(payload);
  const datetime =
    pickString(record, [
      'datetime',
      'serverTime',
      'server_time',
      'now',
      'timestamp',
    ]) ?? '';
  const timezone = pickString(record, ['timezone', 'tz']) ?? 'Asia/Jakarta';
  const date =
    pickString(record, ['date']) ??
    (datetime.length >= 10 ? datetime.slice(0, 10) : '');

  return {
    serverTime: datetime,
    datetime,
    timezone,
    date,
  };
}

export function normalizeHoliday(item: unknown): MagangHubHoliday {
  const record = asRecord(item) ?? {};
  const typeValue = pickString(record, ['scope', 'type']) ?? '';
  return {
    id: pickString(record, ['id']) ?? '',
    date:
      pickString(record, ['date', 'holiday_date', 'holidayDate', 'tanggal']) ??
      '',
    name: pickString(record, ['name', 'title', 'holiday_name', 'nama']) ?? '',
    type: typeValue,
    isNational: typeValue.toUpperCase() === 'NATIONAL',
  };
}

function extractRawItems(
  root: JsonRecord,
  dataObj: JsonRecord | null
): unknown[] {
  if (Array.isArray(root.data)) {
    return root.data;
  }
  if (Array.isArray(dataObj?.items)) {
    return dataObj.items;
  }
  if (Array.isArray(root.items)) {
    return root.items;
  }
  return [];
}

export function extractPaginatedItems(
  payload: unknown,
  fallbackPage: number,
  fallbackLimit: number
): { rawItems: unknown[]; meta: MagangHubPaginationMeta } {
  if (Array.isArray(payload)) {
    return {
      rawItems: payload,
      meta: {
        page: fallbackPage,
        limit: fallbackLimit,
        total: payload.length,
        totalPages: payload.length > 0 ? 1 : 0,
      },
    };
  }

  const root = asRecord(payload) ?? {};
  const dataObj = asRecord(root.data);
  const rawItems = extractRawItems(root, dataObj);

  const metaRec =
    asRecord(root.meta) ??
    asRecord(root.pagination) ??
    asRecord(dataObj?.meta) ??
    root;

  const page =
    pickNumber(metaRec, ['page', 'current_page', 'currentPage']) ??
    fallbackPage;
  const limit =
    pickNumber(metaRec, ['limit', 'per_page', 'perPage']) ?? fallbackLimit;
  const total =
    pickNumber(metaRec, ['total', 'total_items']) ?? rawItems.length;
  const totalPages =
    pickNumber(metaRec, ['total_pages', 'totalPages', 'last_page']) ??
    (limit > 0 ? Math.ceil(total / limit) : 0);

  return {
    rawItems,
    meta: { page, limit, total, totalPages },
  };
}
