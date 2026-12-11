import type {
  MagangHubAttendance,
  MagangHubAttendancesQuery,
  MagangHubCredentials,
  MagangHubDailyLog,
  MagangHubDailyLogsQuery,
  MagangHubEndpointDefinition,
  MagangHubHoliday,
  MagangHubListQuery,
  MagangHubPaginatedResult,
  MagangHubProfile,
  MagangHubSession,
  MagangHubSystemTime,
} from '@repo/contracts';
import {
  requestMonev,
  resolveMagangHubConfig,
  type MagangHubTransportOptions,
  type MonevRequestOptions,
} from './http-transport';
import {
  fetchAttendances,
  fetchDailyLogs,
  fetchHolidaysPage,
  fetchProfile,
  fetchSystemTime,
  findDailyLogByDate,
  listAllHolidays,
} from './read';
import { executeKemnakerSso, type SsoCredentialsInput } from './sso';
import {
  submitAttendanceWithDailyLogRequest,
  updateAttendanceRequest,
  updateAttendanceWithDailyLogRequest,
  type SubmitAttendanceDailyLogParams,
  type UpdateAttendanceDailyLogParams,
  type UpdateAttendanceParams,
} from './write';

export interface MagangHubBaseClient {
  loginWithSso(credentials: SsoCredentialsInput): Promise<MagangHubSession>;
  login(credentials: MagangHubCredentials): Promise<MagangHubSession>;
  request<T>(
    endpoint: MagangHubEndpointDefinition,
    options: MonevRequestOptions
  ): Promise<T>;
  getProfile(accessToken: string): Promise<MagangHubProfile>;
  getDailyLogs(
    accessToken: string,
    params?: MagangHubDailyLogsQuery
  ): Promise<MagangHubPaginatedResult<MagangHubDailyLog>>;
  listDailyLogs(
    accessToken: string,
    query?: MagangHubDailyLogsQuery
  ): Promise<MagangHubPaginatedResult<MagangHubDailyLog>>;
  findDailyLogByDate(
    accessToken: string,
    date: string
  ): Promise<MagangHubDailyLog | null>;
  getAttendances(
    accessToken: string,
    params?: MagangHubAttendancesQuery
  ): Promise<MagangHubPaginatedResult<MagangHubAttendance>>;
  listAttendances(
    accessToken: string,
    query?: MagangHubAttendancesQuery
  ): Promise<MagangHubPaginatedResult<MagangHubAttendance>>;
  getSystemTime(accessToken: string): Promise<MagangHubSystemTime>;
  getHolidaysPage(
    accessToken: string,
    params?: MagangHubListQuery
  ): Promise<MagangHubPaginatedResult<MagangHubHoliday>>;
  listHolidays(
    accessToken: string,
    query?: MagangHubListQuery
  ): Promise<MagangHubPaginatedResult<MagangHubHoliday>>;
  listAllHolidays(accessToken: string): Promise<MagangHubHoliday[]>;
  submitAttendanceWithDailyLog(
    accessToken: string,
    input: SubmitAttendanceDailyLogParams
  ): Promise<MagangHubAttendance>;
  updateAttendanceWithDailyLog(
    accessToken: string,
    attendanceId: string,
    input: UpdateAttendanceDailyLogParams
  ): Promise<MagangHubAttendance>;
  updateAttendance(
    accessToken: string,
    attendanceId: string,
    input: UpdateAttendanceParams
  ): Promise<MagangHubAttendance>;
}

export function createMagangHubClientInternal(
  options: MagangHubTransportOptions = {}
): MagangHubBaseClient {
  const config = resolveMagangHubConfig(options);

  const loginWithSso = (
    credentials: SsoCredentialsInput
  ): Promise<MagangHubSession> => executeKemnakerSso(config, credentials);

  const getDailyLogs = (
    accessToken: string,
    params?: MagangHubDailyLogsQuery
  ) => fetchDailyLogs(config, accessToken, params);

  const getAttendances = (
    accessToken: string,
    params?: MagangHubAttendancesQuery
  ) => fetchAttendances(config, accessToken, params);

  const getHolidaysPage = (accessToken: string, params?: MagangHubListQuery) =>
    fetchHolidaysPage(config, accessToken, params);

  return {
    loginWithSso,
    login: (credentials: MagangHubCredentials) =>
      loginWithSso({
        username: credentials.email,
        password: credentials.password,
      }),
    request: <T>(
      endpoint: MagangHubEndpointDefinition,
      requestOptions: MonevRequestOptions
    ): Promise<T> => requestMonev<T>(config, endpoint, requestOptions),
    getProfile: (accessToken: string) => fetchProfile(config, accessToken),
    getDailyLogs,
    listDailyLogs: (accessToken: string, query?: MagangHubDailyLogsQuery) =>
      getDailyLogs(accessToken, query),
    findDailyLogByDate: (accessToken: string, date: string) =>
      findDailyLogByDate(config, accessToken, date),
    getAttendances,
    listAttendances: (accessToken: string, query?: MagangHubAttendancesQuery) =>
      getAttendances(accessToken, query),
    getSystemTime: (accessToken: string) =>
      fetchSystemTime(config, accessToken),
    getHolidaysPage,
    listHolidays: (accessToken: string, query?: MagangHubListQuery) =>
      getHolidaysPage(accessToken, query),
    listAllHolidays: (accessToken: string) =>
      listAllHolidays(config, accessToken),
    submitAttendanceWithDailyLog: (
      accessToken: string,
      input: SubmitAttendanceDailyLogParams
    ) => submitAttendanceWithDailyLogRequest(config, accessToken, input),
    updateAttendanceWithDailyLog: (
      accessToken: string,
      attendanceId: string,
      input: UpdateAttendanceDailyLogParams
    ) =>
      updateAttendanceWithDailyLogRequest(
        config,
        accessToken,
        attendanceId,
        input
      ),
    updateAttendance: (
      accessToken: string,
      attendanceId: string,
      input: UpdateAttendanceParams
    ) => updateAttendanceRequest(config, accessToken, attendanceId, input),
  };
}
