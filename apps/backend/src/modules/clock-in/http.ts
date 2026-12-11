import { Elysia, t } from 'elysia';
import {
  ClockInInvalidInputError,
  ClockInQueueEntryNotFoundError,
  ClockInUpstreamError,
  type ClockInService,
} from '@repo/contracts';
import type { DbClient } from '@repo/db';
import { errorResponse, type ResponseSetLike } from '../../lib/response';
import { createUserRoute } from '../../lib/role-route';

export interface ClockInRoutesOptions {
  db: DbClient;
  clockInService: ClockInService;
}

function handleClockInRouteError(set: ResponseSetLike, error: unknown) {
  if (error instanceof ClockInInvalidInputError) {
    return errorResponse(set, 400, error);
  }
  if (error instanceof ClockInQueueEntryNotFoundError) {
    return errorResponse(set, 404, error);
  }
  if (error instanceof ClockInUpstreamError) {
    return errorResponse(set, 502, error);
  }
  throw error;
}

const dryRunBody = t.Optional(
  t.Object({ logRotationEntryId: t.Optional(t.String({ minLength: 1 })) })
);
const executeBody = t.Object({
  force: t.Optional(t.Boolean()),
  logRotationEntryId: t.Optional(t.String({ minLength: 1 })),
});

export const clockInRoutes = (options: ClockInRoutesOptions) => {
  const asUser = createUserRoute(options.db, handleClockInRouteError);
  const service = options.clockInService;

  return new Elysia({ name: 'clock-in-routes' })
    .post(
      '/clock-in/dry-run',
      ({ body, ...ctx }) =>
        asUser(ctx, (userId) =>
          service.dryRun(userId, body?.logRotationEntryId)
        ),
      { body: dryRunBody }
    )
    .post(
      '/clock-in',
      ({ body, ...ctx }) =>
        asUser(ctx, (userId) =>
          service.execute(userId, {
            force: body.force,
            logRotationEntryId: body.logRotationEntryId,
          })
        ),
      { body: executeBody }
    )
    .get('/clock-in/logs', (ctx) =>
      asUser(ctx, (userId) => service.listLogs(userId))
    );
};
