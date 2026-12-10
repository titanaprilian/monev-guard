import { Elysia, t } from 'elysia';
import {
  InvalidLogRotationInputError,
  LogRotationEntryNotFoundError,
  type LogRotationService,
} from '@repo/contracts';
import type { DbClient } from '@repo/db';
import {
  errorResponse,
  successResponse,
  type ResponseSetLike,
} from '../../lib/response';
import { requireRole } from '../authentication';
import { createLogRotationService } from './index';

function handleLogRotationRouteError(set: ResponseSetLike, err: unknown) {
  if (err instanceof InvalidLogRotationInputError) {
    return errorResponse(set, 400, err);
  }
  if (err instanceof LogRotationEntryNotFoundError) {
    return errorResponse(set, 404, err);
  }
  throw err;
}

type RawEntry = Record<string, unknown>;

function pickText(
  source: RawEntry,
  camelKey: string,
  snakeKey: string
): string {
  const value = source[camelKey] ?? source[snakeKey];
  return typeof value === 'string' ? value : '';
}

function normalizeEntries(raw: unknown) {
  if (!Array.isArray(raw)) {
    throw new InvalidLogRotationInputError('entries must be an array');
  }
  return raw.map((item) => {
    const source: RawEntry =
      typeof item === 'object' && item !== null ? (item as RawEntry) : {};
    return {
      activityLog: pickText(source, 'activityLog', 'activity_log'),
      lessonLearned: pickText(source, 'lessonLearned', 'lesson_learned'),
      obstacles: pickText(source, 'obstacles', 'obstacles'),
    };
  });
}

export interface LogRotationRoutesOptions {
  db: DbClient;
  logRotationService?: LogRotationService;
}

interface RouteContext {
  headers: Record<string, string | undefined>;
  set: ResponseSetLike;
}

export const logRotationRoutes = (options: LogRotationRoutesOptions) => {
  const service =
    options.logRotationService ?? createLogRotationService(options.db);

  async function asUser(
    ctx: RouteContext,
    run: (userId: string) => Promise<unknown>
  ) {
    const guard = await requireRole(options.db, 'user', ctx);
    if (!guard.ok) {
      return guard.response;
    }
    try {
      return successResponse(await run(guard.user.id));
    } catch (err) {
      return handleLogRotationRouteError(ctx.set, err);
    }
  }

  const textFields = {
    activityLog: t.Optional(t.String()),
    lessonLearned: t.Optional(t.String()),
    obstacles: t.Optional(t.String()),
  };

  return new Elysia({ name: 'log-rotation-routes' })
    .get('/log-rotations', (ctx) =>
      asUser(ctx, (userId) => service.listEntries(userId))
    )
    .post(
      '/log-rotations',
      ({ body, ...ctx }) =>
        asUser(ctx, (userId) =>
          service.createEntry({
            userId,
            activityLog: body.activityLog ?? '',
            lessonLearned: body.lessonLearned ?? '',
            obstacles: body.obstacles ?? '',
          })
        ),
      { body: t.Object(textFields) }
    )
    .post(
      '/log-rotations/bulk',
      ({ body, ...ctx }) =>
        asUser(ctx, (userId) =>
          service.bulkCreateEntries({
            userId,
            entries: normalizeEntries(body.entries),
          })
        ),
      { body: t.Object({ entries: t.Optional(t.Any()) }) }
    )
    .patch(
      '/log-rotations/reorder',
      ({ body, ...ctx }) =>
        asUser(ctx, (userId) =>
          service.reorderEntries({ userId, entryIds: body.entryIds })
        ),
      { body: t.Object({ entryIds: t.Array(t.String()) }) }
    )
    .patch(
      '/log-rotations/:id',
      ({ params, body, ...ctx }) =>
        asUser(ctx, (userId) =>
          service.updateEntry({ userId, entryId: params.id, ...body })
        ),
      { body: t.Object({ ...textFields, used: t.Optional(t.Boolean()) }) }
    )
    .delete('/log-rotations/:id', ({ params, ...ctx }) =>
      asUser(ctx, async (userId) => {
        await service.deleteEntry({ userId, entryId: params.id });
        return { success: true };
      })
    );
};
