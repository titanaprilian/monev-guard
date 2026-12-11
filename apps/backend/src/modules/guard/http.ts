import { Elysia, t } from 'elysia';
import {
  GuardRequiresSiapkerjaError,
  InvalidGuardInputError,
  type GuardService,
  type Weekday,
} from '@repo/contracts';
import type { DbClient } from '@repo/db';
import { errorResponse, type ResponseSetLike } from '../../lib/response';
import { createUserRoute } from '../../lib/role-route';
import { createGuardService } from './index';

function handleGuardRouteError(set: ResponseSetLike, err: unknown) {
  if (
    err instanceof InvalidGuardInputError ||
    err instanceof GuardRequiresSiapkerjaError
  ) {
    return errorResponse(set, 400, err);
  }
  throw err;
}

export interface GuardRoutesOptions {
  db: DbClient;
  guardService?: GuardService;
}

const nullableString = t.Optional(t.Union([t.String(), t.Null()]));
const nullableNumber = t.Optional(t.Union([t.Number(), t.Null()]));

const guardConfigBody = t.Object({
  autoAbsen: t.Optional(t.Boolean()),
  clockInTime: t.Optional(t.String()),
  offDays: t.Optional(t.Array(t.String())),
  skipNationalHolidays: t.Optional(t.Boolean()),
  location: nullableString,
  latitude: nullableNumber,
  longitude: nullableNumber,
});

export const guardRoutes = (options: GuardRoutesOptions) => {
  const service = options.guardService ?? createGuardService(options.db);
  const asUser = createUserRoute(options.db, handleGuardRouteError);

  return new Elysia({ name: 'guard-routes' })
    .get('/guard', (ctx) => asUser(ctx, (userId) => service.getConfig(userId)))
    .put(
      '/guard',
      ({ body, ...ctx }) =>
        asUser(ctx, (userId) =>
          service.updateConfig(userId, {
            autoAbsen: body.autoAbsen ?? false,
            clockInTime: body.clockInTime ?? '',
            offDays: (body.offDays ?? []) as Weekday[],
            skipNationalHolidays: body.skipNationalHolidays ?? true,
            location: body.location ?? null,
            latitude: body.latitude ?? null,
            longitude: body.longitude ?? null,
          })
        ),
      { body: guardConfigBody }
    );
};
