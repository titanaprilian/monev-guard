import { Elysia, t } from 'elysia';
import {
  InvalidSiapkerjaCredentialsError,
  SiapkerjaNotConnectedError,
  SiapkerjaUpstreamError,
} from '@repo/contracts';
import type { DbClient } from '@repo/db';
import { errorResponse, type ResponseSetLike } from '../../lib/response';
import { createUserRoute } from '../../lib/role-route';
import {
  AttendanceNotConfiguredError,
  AttendanceUpstreamError,
  InvalidAttendanceDateRangeError,
  type AttendanceService,
} from './index';

export interface AttendanceRoutesOptions {
  db: DbClient;
  attendanceService: AttendanceService;
}

function handleAttendanceRouteError(set: ResponseSetLike, error: unknown) {
  if (error instanceof InvalidAttendanceDateRangeError) {
    return errorResponse(set, 400, error);
  }
  if (error instanceof AttendanceNotConfiguredError) {
    return errorResponse(set, 409, error);
  }
  if (error instanceof SiapkerjaNotConnectedError) {
    return errorResponse(set, 404, error);
  }
  if (error instanceof InvalidSiapkerjaCredentialsError) {
    return errorResponse(set, 401, error);
  }
  if (
    error instanceof SiapkerjaUpstreamError ||
    error instanceof AttendanceUpstreamError
  ) {
    return errorResponse(set, 502, error);
  }
  throw error;
}

const dateString = t.String({
  minLength: 10,
  maxLength: 10,
  pattern: '^\\d{4}-\\d{2}-\\d{2}$',
});

export const attendanceRoutes = (options: AttendanceRoutesOptions) => {
  const asUser = createUserRoute(options.db, handleAttendanceRouteError);
  const service = options.attendanceService;

  return new Elysia({ name: 'attendance-routes' })
    .get('/attendances/today', (ctx) =>
      asUser(ctx, (userId) => service.getTodayStatus(userId))
    )
    .get(
      '/attendances',
      ({ query, ...ctx }) =>
        asUser(ctx, (userId) => service.listRange(userId, query)),
      {
        query: t.Object({
          startDate: dateString,
          endDate: dateString,
        }),
      }
    );
};
