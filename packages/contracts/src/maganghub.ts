export const MAGANGHUB_DEFAULT_URLS = {
  monevApi: 'https://monev-api.maganghub.kemnaker.go.id/api/v1',
  kemnakerSso: 'https://account.kemnaker.go.id',
  webOrigin: 'https://monev.maganghub.kemnaker.go.id',
} as const;

export type MagangHubServiceKind = 'monev-api' | 'kemnaker-sso';

export type MagangHubEndpointCategory = 'sso' | 'monev';

export type MagangHubHttpMethod = 'GET' | 'POST' | 'PUT';

export type MagangHubSsoStep =
  'init' | 'sso_page' | 'csrf' | 'credentials' | 'redirect' | 'callback';

export type MagangHubEndpointId =
  | 'ssoInit'
  | 'ssoPage'
  | 'ssoLogin'
  | 'ssoRedirect'
  | 'ssoCallback'
  | 'getProfile'
  | 'listDailyLogs'
  | 'listAttendances'
  | 'submitAttendanceWithDailyLog'
  | 'updateAttendanceWithDailyLog'
  | 'updateAttendance'
  | 'getSystemTime'
  | 'listHolidays';

export type MagangHubEndpointDefinition = {
  readonly id: MagangHubEndpointId;
  readonly service: MagangHubServiceKind;
  readonly category: MagangHubEndpointCategory;
  readonly method: MagangHubHttpMethod;
  readonly path: string;
  readonly requiresAuth: boolean;
  readonly description: string;
  readonly stepOrder?: 1 | 2 | 3 | 4 | 5;
};

export const MAGANGHUB_ENDPOINTS = {
  ssoInit: {
    id: 'ssoInit',
    service: 'monev-api',
    category: 'sso',
    method: 'GET',
    path: '/auth/login',
    requiresAuth: false,
    stepOrder: 1,
    description:
      'Initiate Kemnaker SSO OAuth flow and obtain the SSO redirect URL.',
  },
  ssoPage: {
    id: 'ssoPage',
    service: 'kemnaker-sso',
    category: 'sso',
    method: 'GET',
    path: '/login',
    requiresAuth: false,
    stepOrder: 2,
    description:
      'Fetch Kemnaker SSO login page HTML and extract CSRF token and session cookies.',
  },
  ssoLogin: {
    id: 'ssoLogin',
    service: 'kemnaker-sso',
    category: 'sso',
    method: 'POST',
    path: '/auth/login',
    requiresAuth: false,
    stepOrder: 3,
    description:
      'Submit Kemnaker credentials and CSRF token to authenticate the SSO session.',
  },
  ssoRedirect: {
    id: 'ssoRedirect',
    service: 'kemnaker-sso',
    category: 'sso',
    method: 'GET',
    path: '/oauth/authorize',
    requiresAuth: false,
    stepOrder: 4,
    description:
      'Follow OAuth authorization redirect to capture the authorization code and state.',
  },
  ssoCallback: {
    id: 'ssoCallback',
    service: 'monev-api',
    category: 'sso',
    method: 'GET',
    path: '/auth/login/callback',
    requiresAuth: false,
    stepOrder: 5,
    description:
      'Exchange the OAuth authorization code and state for a Monev API access token.',
  },
  getProfile: {
    id: 'getProfile',
    service: 'monev-api',
    category: 'monev',
    method: 'GET',
    path: '/users/me',
    requiresAuth: true,
    description: 'Fetch the authenticated participant profile.',
  },
  listDailyLogs: {
    id: 'listDailyLogs',
    service: 'monev-api',
    category: 'monev',
    method: 'GET',
    path: '/daily-logs',
    requiresAuth: true,
    description: 'List paginated daily logs for the authenticated participant.',
  },
  listAttendances: {
    id: 'listAttendances',
    service: 'monev-api',
    category: 'monev',
    method: 'GET',
    path: '/attendances',
    requiresAuth: true,
    description:
      'List paginated attendance records for the authenticated participant.',
  },
  submitAttendanceWithDailyLog: {
    id: 'submitAttendanceWithDailyLog',
    service: 'monev-api',
    category: 'monev',
    method: 'POST',
    path: '/attendances/with-daily-log',
    requiresAuth: true,
    description:
      'Create a new attendance record together with its daily log entry.',
  },
  updateAttendanceWithDailyLog: {
    id: 'updateAttendanceWithDailyLog',
    service: 'monev-api',
    category: 'monev',
    method: 'PUT',
    path: '/attendances/{id}/with-daily-log',
    requiresAuth: true,
    description:
      'Update an existing PRESENT attendance record together with its daily log entry.',
  },
  updateAttendance: {
    id: 'updateAttendance',
    service: 'monev-api',
    category: 'monev',
    method: 'PUT',
    path: '/attendances/{id}',
    requiresAuth: true,
    description:
      'Update an existing non-PRESENT attendance record without a daily log.',
  },
  getSystemTime: {
    id: 'getSystemTime',
    service: 'monev-api',
    category: 'monev',
    method: 'GET',
    path: '/system/time',
    requiresAuth: true,
    description: 'Fetch authoritative upstream server time and timezone.',
  },
  listHolidays: {
    id: 'listHolidays',
    service: 'monev-api',
    category: 'monev',
    method: 'GET',
    path: '/holidays',
    requiresAuth: true,
    description: 'List paginated holiday calendar entries.',
  },
} as const satisfies Record<MagangHubEndpointId, MagangHubEndpointDefinition>;

export type MagangHubClientConfig = {
  monevApiBaseUrl?: string;
  kemnakerSsoBaseUrl?: string;
  webOrigin?: string;
  timeoutMs?: number;
};

export type MagangHubCredentials = {
  email: string;
  password: string;
};

export type MagangHubSession = {
  accessToken: string;
  expiresAt?: string | null;
};

export type MagangHubProfile = {
  id: string;
  name: string;
  email: string | null;
  phone?: string | null;
  nim?: string | null;
  nik?: string | null;
  photoUrl: string | null;
  programName?: string | null;
  companyName?: string | null;
  mentorName?: string | null;
  raw: Record<string, unknown>;
};

export type MagangHubDailyLog = {
  id: string;
  date: string;
  activity: string;
  lessonLearned?: string | null;
  obstacles?: string | null;
  status?: string | null;
  attendanceId?: string | null;
  reviewedAt?: string | null;
  createdAt?: string | null;
  updatedAt?: string | null;
};

export type MagangHubAttendanceStatus =
  'PRESENT' | 'PERMIT' | 'SICK' | 'ABSENT' | 'ON_LEAVE';

export type MagangHubAttendance = {
  id: string;
  date: string;
  status: string;
  checkInTime?: string | null;
  checkOutTime?: string | null;
  createdAt: string | null;
  approvalStatus: string | null;
  reviewedAt: string | null;
  leaveReason: string | null;
  latitude: number | null;
  longitude: number | null;
  notes?: string | null;
  dailyLog?: MagangHubDailyLog | null;
};

export type SubmitAttendanceWithDailyLogInput = {
  date: string;
  status: MagangHubAttendanceStatus;
  activity: string;
  notes?: string;
};

export type UpdateAttendanceWithDailyLogInput = {
  id: string;
  status: MagangHubAttendanceStatus;
  activity: string;
  notes?: string;
};

export type UpdateAttendanceInput = {
  id: string;
  status: Exclude<MagangHubAttendanceStatus, 'PRESENT'>;
  notes?: string;
};

export type MagangHubSystemTime = {
  serverTime: string;
  datetime?: string;
  timezone: string;
  date: string;
};

export type MagangHubHoliday = {
  id: string;
  date: string;
  name: string;
  type: string;
  isNational: boolean;
};

export type MagangHubListQuery = {
  page?: number;
  limit?: number;
};

export type MagangHubDailyLogsQuery = MagangHubListQuery & {
  participantId?: string;
  date?: string;
};

export type MagangHubAttendancesQuery = MagangHubListQuery & {
  participantId?: string;
  startDate?: string;
  endDate?: string;
};

export type MagangHubPaginationMeta = {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
};

export type MagangHubPaginatedResult<T> = {
  items: T[];
  meta: MagangHubPaginationMeta;
};

export type MagangHubErrorOptions = {
  statusCode?: number;
  endpoint?: MagangHubEndpointId | string;
  responseBody?: unknown;
  cause?: unknown;
};

export class MagangHubApiError extends Error {
  readonly statusCode?: number;
  readonly endpoint?: MagangHubEndpointId | string;
  readonly responseBody?: unknown;

  constructor(message: string, options: MagangHubErrorOptions = {}) {
    super(
      message,
      options.cause !== undefined ? { cause: options.cause } : undefined
    );
    this.name = 'MagangHubApiError';
    this.statusCode = options.statusCode;
    this.endpoint = options.endpoint;
    this.responseBody = options.responseBody;
  }

  get rawBody(): unknown {
    return this.responseBody;
  }
}

export class MagangHubUnauthorizedError extends MagangHubApiError {
  declare readonly statusCode: 401 | 403;

  constructor(
    message: string = 'MagangHub unauthorized',
    options: Omit<MagangHubErrorOptions, 'statusCode'> & {
      statusCode?: 401 | 403;
    } = {}
  ) {
    super(message, { ...options, statusCode: options.statusCode ?? 401 });
    this.name = 'MagangHubUnauthorizedError';
  }
}

export class MagangHubSsoError extends MagangHubApiError {
  readonly step: MagangHubSsoStep;

  constructor(
    step: MagangHubSsoStep,
    message: string,
    options: MagangHubErrorOptions = {}
  ) {
    super(message, options);
    this.name = 'MagangHubSsoError';
    this.step = step;
  }
}

export class MagangHubTimeoutError extends MagangHubApiError {
  readonly timeoutMs?: number;

  constructor(
    message: string = 'MagangHub request timed out',
    options: MagangHubErrorOptions & { timeoutMs?: number } = {}
  ) {
    super(message, options);
    this.name = 'MagangHubTimeoutError';
    this.timeoutMs = options.timeoutMs;
  }
}

export interface MagangHubClient {
  login(credentials: MagangHubCredentials): Promise<MagangHubSession>;
  getProfile(accessToken: string): Promise<MagangHubProfile>;
  listDailyLogs(
    accessToken: string,
    query?: MagangHubDailyLogsQuery
  ): Promise<MagangHubPaginatedResult<MagangHubDailyLog>>;
  getAttendances(
    accessToken: string,
    query?: MagangHubAttendancesQuery
  ): Promise<MagangHubPaginatedResult<MagangHubAttendance>>;
  listAttendances(
    accessToken: string,
    query?: MagangHubAttendancesQuery
  ): Promise<MagangHubPaginatedResult<MagangHubAttendance>>;
  submitAttendanceWithDailyLog(
    accessToken: string,
    input: SubmitAttendanceWithDailyLogInput
  ): Promise<MagangHubAttendance>;
  updateAttendanceWithDailyLog(
    accessToken: string,
    input: UpdateAttendanceWithDailyLogInput
  ): Promise<MagangHubAttendance>;
  updateAttendance(
    accessToken: string,
    input: UpdateAttendanceInput
  ): Promise<MagangHubAttendance>;
  getSystemTime(accessToken: string): Promise<MagangHubSystemTime>;
  listHolidays(
    accessToken: string,
    query?: MagangHubListQuery
  ): Promise<MagangHubPaginatedResult<MagangHubHoliday>>;
  findDailyLogByDate(
    accessToken: string,
    date: string
  ): Promise<MagangHubDailyLog | null>;
  listAllHolidays(accessToken: string): Promise<MagangHubHoliday[]>;
}
