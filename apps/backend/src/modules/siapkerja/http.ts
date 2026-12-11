import { Elysia, t } from 'elysia';
import {
  InvalidSiapkerjaCredentialsError,
  InvalidSiapkerjaInputError,
  SiapkerjaUpstreamError,
  type SiapkerjaService,
} from '@repo/contracts';
import type { DbClient } from '@repo/db';
import { errorResponse, type ResponseSetLike } from '../../lib/response';
import { createUserRoute } from '../../lib/role-route';

export interface SiapkerjaRoutesOptions {
  db: DbClient;
  siapkerjaService: SiapkerjaService;
}

function handleSiapkerjaRouteError(set: ResponseSetLike, err: unknown) {
  if (err instanceof InvalidSiapkerjaInputError) {
    return errorResponse(set, 400, err);
  }
  if (err instanceof InvalidSiapkerjaCredentialsError) {
    return errorResponse(set, 401, err);
  }
  if (err instanceof SiapkerjaUpstreamError) {
    return errorResponse(set, 502, err);
  }
  throw err;
}

export const siapkerjaRoutes = (options: SiapkerjaRoutesOptions) => {
  const { siapkerjaService: service } = options;
  const asUser = createUserRoute(options.db, handleSiapkerjaRouteError);

  const credentialsBody = t.Object({
    username: t.String(),
    password: t.String(),
  });

  return new Elysia({ name: 'siapkerja-routes' })
    .get('/siapkerja/connection', (ctx) =>
      asUser(ctx, (userId) => service.getConnectionStatus(userId))
    )
    .post(
      '/siapkerja/connection',
      ({ body, ...ctx }) =>
        asUser(ctx, (userId) =>
          service.connect(userId, {
            username: body.username,
            password: body.password,
          })
        ),
      { body: credentialsBody }
    )
    .put(
      '/siapkerja/connection',
      ({ body, ...ctx }) =>
        asUser(ctx, (userId) =>
          service.connect(userId, {
            username: body.username,
            password: body.password,
          })
        ),
      { body: credentialsBody }
    );
};
