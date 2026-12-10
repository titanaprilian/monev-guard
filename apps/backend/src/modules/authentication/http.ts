import { Elysia, t } from 'elysia';
import {
  AccountLockedError,
  EmailAlreadyRegisteredError,
  InvalidCredentialsError,
  InvalidRegistrationInputError,
  UnauthorizedError,
  UserNotFoundError,
  type AuthResult,
  type AuthenticationService,
} from '@repo/contracts';
import { errorResponse, successResponse } from '../../lib/response';
import { createAuthenticationServiceInternal } from './internal/authentication-service';
import { verifyJwt } from './internal/jwt';

export interface AuthRoutesOptions {
  db?: Parameters<typeof createAuthenticationServiceInternal>[0];
  authService?: AuthenticationService;
}

interface RefreshCookieHandle {
  value?: unknown;
  set: (options: Record<string, unknown>) => void;
}

function respondWithAuthTokens(
  result: AuthResult,
  headers: Record<string, string | undefined>,
  refreshToken?: RefreshCookieHandle
) {
  const isMobile = headers['x-client-type'] === 'mobile';

  if (isMobile) {
    return successResponse({
      ...result.user,
      user: result.user,
      tokens: {
        accessToken: result.tokens.accessToken,
        refreshToken: result.tokens.refreshToken,
      },
    });
  }

  refreshToken?.set({
    value: result.tokens.refreshToken,
    httpOnly: true,
    secure: true,
    path: '/',
    sameSite: 'lax',
  });
  return successResponse({
    ...result.user,
    user: result.user,
    tokens: {
      accessToken: result.tokens.accessToken,
    },
  });
}

function clearRefreshCookie(refreshToken?: RefreshCookieHandle) {
  refreshToken?.set({
    value: '',
    httpOnly: true,
    secure: true,
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
    expires: new Date(0),
  });
}

function extractBearerToken(
  headers: Record<string, string | undefined>,
  set: { status?: number | string }
): string | ReturnType<typeof errorResponse> {
  const authHeader = headers['authorization'];
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return errorResponse(
      set,
      401,
      new UnauthorizedError('missing or invalid authorization header')
    );
  }
  return authHeader.substring(7);
}

export const authRoutes = (options: AuthRoutesOptions) => {
  const auth =
    options.authService ?? createAuthenticationServiceInternal(options.db!);

  return new Elysia({ name: 'auth-routes' })
    .post(
      '/auth/register',
      async ({ body, set, headers, cookie: { refreshToken } }) => {
        try {
          const result = await auth.register(body);
          return respondWithAuthTokens(result, headers, refreshToken);
        } catch (error) {
          if (error instanceof EmailAlreadyRegisteredError) {
            return errorResponse(set, 409, error);
          }
          if (error instanceof InvalidRegistrationInputError) {
            return errorResponse(set, 400, error);
          }
          throw error;
        }
      },
      {
        body: t.Object({
          name: t.String(),
          email: t.String(),
          password: t.String(),
        }),
      }
    )
    .post(
      '/auth/login',
      async ({ body, set, headers, cookie: { refreshToken } }) => {
        try {
          const result = await auth.verifyCredentials(body);
          return respondWithAuthTokens(result, headers, refreshToken);
        } catch (error) {
          if (error instanceof InvalidCredentialsError) {
            return errorResponse(set, 401, error);
          }
          if (error instanceof AccountLockedError) {
            return errorResponse(set, 429, error);
          }
          throw error;
        }
      },
      {
        body: t.Object({
          email: t.String(),
          password: t.String(),
        }),
      }
    )
    .get('/auth/me', async ({ headers, set }) => {
      const tokenOrError = extractBearerToken(headers, set);
      if (typeof tokenOrError !== 'string') {
        return tokenOrError;
      }
      try {
        const payload = verifyJwt(tokenOrError);
        const user = await auth.getUserProfile(payload.sub);
        return successResponse(user);
      } catch (error) {
        if (error instanceof UserNotFoundError) {
          return errorResponse(set, 404, error);
        }
        return errorResponse(set, 401, new UnauthorizedError('unauthorized'));
      }
    })
    .post(
      '/auth/logout',
      async ({ body, set, cookie: { refreshToken } }) => {
        const token = body?.refreshToken || refreshToken?.value;
        if (typeof token !== 'string') {
          return errorResponse(
            set,
            400,
            new InvalidRegistrationInputError('refresh token is required')
          );
        }
        await auth.logout(token);
        clearRefreshCookie(refreshToken);
        return successResponse({ success: true });
      },
      {
        body: t.Optional(
          t.Object({
            refreshToken: t.Optional(t.String()),
          })
        ),
      }
    )
    .post(
      '/auth/logout-all',
      async ({ headers, set, cookie: { refreshToken } }) => {
        const tokenOrError = extractBearerToken(headers, set);
        if (typeof tokenOrError !== 'string') {
          return tokenOrError;
        }
        try {
          const payload = verifyJwt(tokenOrError);
          await auth.logoutAll(payload.sub);
          clearRefreshCookie(refreshToken);
          return successResponse({ success: true });
        } catch {
          return errorResponse(set, 401, new UnauthorizedError('unauthorized'));
        }
      }
    )
    .post(
      '/auth/refresh',
      async ({ body, set, headers, cookie: { refreshToken } }) => {
        try {
          const token = body?.refreshToken || refreshToken?.value;
          if (!token || typeof token !== 'string') {
            return errorResponse(
              set,
              401,
              new UnauthorizedError('refresh token is required')
            );
          }

          const result = await auth.refresh(token);
          return respondWithAuthTokens(result, headers, refreshToken);
        } catch (error) {
          if (error instanceof UnauthorizedError) {
            return errorResponse(set, 401, error);
          }
          throw error;
        }
      },
      {
        body: t.Optional(
          t.Object({
            refreshToken: t.Optional(t.String()),
          })
        ),
      }
    );
};
