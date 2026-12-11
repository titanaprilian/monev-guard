import type { DbClient } from '@repo/db';
import { requireRole } from '../modules/authentication';
import { successResponse, type ResponseSetLike } from './response';

export interface RoleRouteContext {
  headers: Record<string, string | undefined>;
  set: ResponseSetLike;
}

export type RoleRouteErrorHandler = (
  set: ResponseSetLike,
  err: unknown
) => unknown;

/**
 * Builds the shared `'user'`-scoped route handler: guards the live role,
 * wraps the result in the success envelope, and delegates domain errors to the
 * module's own mapper.
 */
export function createUserRoute(db: DbClient, onError: RoleRouteErrorHandler) {
  return async function asUser(
    ctx: RoleRouteContext,
    run: (userId: string) => Promise<unknown>
  ) {
    const guard = await requireRole(db, 'user', ctx);
    if (!guard.ok) {
      return guard.response;
    }
    try {
      return successResponse(await run(guard.user.id));
    } catch (err) {
      return onError(ctx.set, err);
    }
  };
}
