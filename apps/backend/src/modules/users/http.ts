import { Elysia, t } from 'elysia';
import {
  EmailAlreadyExistsError,
  InvalidUserInputError,
  LastAdminDeletionError,
  LastAdminDemotionError,
  SelfDeletionNotAllowedError,
  SelfDemotionNotAllowedError,
  UserNotFoundError,
  type UserRole,
  type UsersService,
} from '@repo/contracts';
import type { DbClient } from '@repo/db';
import {
  errorResponse,
  successResponse,
  type ResponseSetLike,
} from '../../lib/response';
import { requireAdmin } from '../authentication';
import { createUsersServiceInternal } from './internal/users-service';

const USER_ERROR_STATUS_MAP: ReadonlyArray<
  readonly [number, ReadonlyArray<new (...args: never[]) => Error>]
> = [
  [400, [InvalidUserInputError]],
  [404, [UserNotFoundError]],
  [
    409,
    [
      EmailAlreadyExistsError,
      SelfDemotionNotAllowedError,
      LastAdminDemotionError,
      SelfDeletionNotAllowedError,
      LastAdminDeletionError,
    ],
  ],
];

function handleUsersRouteError(set: ResponseSetLike, err: unknown) {
  for (const [status, errorClasses] of USER_ERROR_STATUS_MAP) {
    if (errorClasses.some((ErrorClass) => err instanceof ErrorClass)) {
      return errorResponse(set, status, err as Error);
    }
  }
  throw err;
}

const userProfileBodySchema = t.Object({
  name: t.Optional(t.String()),
  email: t.Optional(t.String()),
  role: t.Optional(t.String()),
});

export interface UsersRoutesOptions {
  db: DbClient;
  usersService?: UsersService;
}

export const usersRoutes = (options: UsersRoutesOptions) => {
  const usersService =
    options.usersService ?? createUsersServiceInternal(options.db);

  return new Elysia({ name: 'users-routes' })
    .get('/users', async ({ headers, set }) => {
      const guard = await requireAdmin(options.db, { headers, set });
      if (!guard.ok) {
        return guard.response;
      }

      const directory = await usersService.listUsers();
      return successResponse(directory);
    })
    .post(
      '/users',
      async ({ body, headers, set }) => {
        const guard = await requireAdmin(options.db, { headers, set });
        if (!guard.ok) {
          return guard.response;
        }

        try {
          const created = await usersService.createUser({
            name: body.name ?? '',
            email: body.email ?? '',
            password: body.password ?? '',
            role: body.role as UserRole | undefined,
          });
          return successResponse(created);
        } catch (err) {
          return handleUsersRouteError(set, err);
        }
      },
      {
        body: t.Object({
          password: t.Optional(t.String()),
          ...userProfileBodySchema.properties,
        }),
      }
    )
    .patch(
      '/users/:id',
      async ({ params, body, headers, set }) => {
        const guard = await requireAdmin(options.db, { headers, set });
        if (!guard.ok) {
          return guard.response;
        }

        try {
          const updated = await usersService.updateUser({
            userId: params.id,
            actorUserId: guard.user.id,
            name: body.name ?? '',
            email: body.email ?? '',
            role: (body.role ?? '') as UserRole,
          });
          return successResponse(updated);
        } catch (err) {
          return handleUsersRouteError(set, err);
        }
      },
      {
        body: userProfileBodySchema,
      }
    )
    .patch(
      '/users/:id/password',
      async ({ params, body, headers, set }) => {
        const guard = await requireAdmin(options.db, { headers, set });
        if (!guard.ok) {
          return guard.response;
        }

        try {
          await usersService.changeUserPassword({
            userId: params.id,
            password: body.password ?? '',
          });
          return successResponse({ success: true });
        } catch (err) {
          return handleUsersRouteError(set, err);
        }
      },
      {
        body: t.Object({
          password: t.Optional(t.String()),
        }),
      }
    )
    .delete('/users/:id', async ({ params, headers, set }) => {
      const guard = await requireAdmin(options.db, { headers, set });
      if (!guard.ok) {
        return guard.response;
      }

      try {
        await usersService.deleteUser({
          userId: params.id,
          actorUserId: guard.user.id,
        });
        return successResponse({ success: true });
      } catch (err) {
        return handleUsersRouteError(set, err);
      }
    });
};
