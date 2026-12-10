import { Elysia, t } from 'elysia';
import {
  EmailAlreadyExistsError,
  InvalidUserInputError,
  UserNotFoundError,
  type UserRole,
  type UsersService,
} from '@repo/contracts';
import type { DbClient } from '@repo/db';
import { errorResponse, successResponse } from '../../lib/response';
import { requireAdmin } from '../authentication';
import { createUsersServiceInternal } from './internal/users-service';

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
          if (err instanceof InvalidUserInputError) {
            return errorResponse(set, 400, err);
          }
          if (err instanceof EmailAlreadyExistsError) {
            return errorResponse(set, 409, err);
          }
          throw err;
        }
      },
      {
        body: t.Object({
          name: t.Optional(t.String()),
          email: t.Optional(t.String()),
          password: t.Optional(t.String()),
          role: t.Optional(t.String()),
        }),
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
          if (err instanceof InvalidUserInputError) {
            return errorResponse(set, 400, err);
          }
          if (err instanceof UserNotFoundError) {
            return errorResponse(set, 404, err);
          }
          throw err;
        }
      },
      {
        body: t.Object({
          password: t.Optional(t.String()),
        }),
      }
    );
};
