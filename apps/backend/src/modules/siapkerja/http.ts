import { Elysia, t } from 'elysia';
import {
  InvalidSiapkerjaCredentialsError,
  InvalidSiapkerjaInputError,
  MagangHubApiError,
  MagangHubSsoError,
  SiapkerjaNotConnectedError,
  SiapkerjaUpstreamError,
  type ConnectSiapkerjaInput,
  type SiapkerjaService,
} from '@repo/contracts';
import type { DbClient } from '@repo/db';
import { errorResponse, type ResponseSetLike } from '../../lib/response';
import { createUserRoute, type RoleRouteContext } from '../../lib/role-route';

export interface SiapkerjaRoutesOptions {
  db: DbClient;
  siapkerjaService: SiapkerjaService;
}

function handleSiapkerjaRouteError(set: ResponseSetLike, err: unknown) {
  if (err instanceof InvalidSiapkerjaInputError) {
    return errorResponse(set, 400, err);
  }
  if (err instanceof SiapkerjaNotConnectedError) {
    return errorResponse(set, 404, err);
  }
  if (err instanceof InvalidSiapkerjaCredentialsError) {
    return errorResponse(set, 401, err);
  }
  if (err instanceof SiapkerjaUpstreamError) {
    if (err.cause instanceof MagangHubApiError) {
      const cause = err.cause;
      console.error('SiapKerja upstream request failed', {
        ...(cause instanceof MagangHubSsoError ? { step: cause.step } : {}),
        ...(cause.endpoint ? { endpoint: cause.endpoint } : {}),
        ...(cause.statusCode !== undefined
          ? { statusCode: cause.statusCode }
          : {}),
      });
    }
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

  const connectRoute = (
    ctx: RoleRouteContext & { body: ConnectSiapkerjaInput }
  ) => asUser(ctx, (userId) => service.connect(userId, ctx.body));

  return new Elysia({ name: 'siapkerja-routes' })
    .get('/siapkerja/connection', (ctx) =>
      asUser(ctx, (userId) => service.getConnectionStatus(userId))
    )
    .post('/siapkerja/connection', connectRoute, { body: credentialsBody })
    .put('/siapkerja/connection', connectRoute, { body: credentialsBody })
    .post('/siapkerja/verify', (ctx) =>
      asUser(ctx, (userId) => service.verify(userId))
    )
    .delete('/siapkerja', (ctx) =>
      asUser(ctx, (userId) => service.disconnect(userId))
    );
};
