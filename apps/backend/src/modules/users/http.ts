import { Elysia } from 'elysia';
import type { UsersService } from '@repo/contracts';
import type { DbClient } from '@repo/db';
import { successResponse } from '../../lib/response';
import { requireAdmin } from '../authentication';
import { createUsersServiceInternal } from './internal/users-service';

export interface UsersRoutesOptions {
  db: DbClient;
  usersService?: UsersService;
}

export const usersRoutes = (options: UsersRoutesOptions) => {
  const usersService =
    options.usersService ?? createUsersServiceInternal(options.db);

  return new Elysia({ name: 'users-routes' }).get(
    '/users',
    async ({ headers, set }) => {
      const guard = await requireAdmin(options.db, { headers, set });
      if (!guard.ok) {
        return guard.response;
      }

      const directory = await usersService.listUsers();
      return successResponse(directory);
    }
  );
};
