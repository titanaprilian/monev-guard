import { describe, expect, it } from 'vitest';
import { Elysia } from 'elysia';
import {
  AccountLockedError,
  EmailAlreadyRegisteredError,
  InvalidCredentialsError,
  InvalidRegistrationInputError,
  UnauthorizedError,
  UserNotFoundError,
  type AuthResult,
  type AuthenticationService,
  type User,
} from '@repo/contracts';
import { authRoutes } from '../../../src/modules/authentication/http';
import { signJwt } from '../../../src/modules/authentication/internal/jwt';

function createMockAuthService(
  overrides: Partial<AuthenticationService> = {}
): AuthenticationService {
  const user: User = {
    id: 'user-1',
    email: 'user@example.com',
    name: 'Test User',
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
  };
  const authResult: AuthResult = {
    user,
    tokens: {
      accessToken: 'access-token',
      refreshToken: 'refresh-token',
    },
    accessToken: 'access-token',
    refreshToken: 'refresh-token',
  };

  return {
    register: async () => authResult,
    verifyCredentials: async () => authResult,
    getUserProfile: async () => user,
    logout: async () => undefined,
    logoutAll: async () => undefined,
    refresh: async () => authResult,
    ...overrides,
  };
}

describe('authRoutes runtime body validation', () => {
  it('rejects invalid /auth/register body with 422', async () => {
    const app = new Elysia().use(
      authRoutes({ authService: createMockAuthService() })
    );

    const response = await app.handle(
      new Request('http://localhost/auth/register', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: 'user@example.com' }),
      })
    );

    expect(response.status).toBe(422);
  });

  it('rejects invalid /auth/login body with 422', async () => {
    const app = new Elysia().use(
      authRoutes({ authService: createMockAuthService() })
    );

    const response = await app.handle(
      new Request('http://localhost/auth/login', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: 123, password: 'secret' }),
      })
    );

    expect(response.status).toBe(422);
  });

  it('rejects non-string refreshToken in /auth/logout body with 422', async () => {
    const app = new Elysia().use(
      authRoutes({ authService: createMockAuthService() })
    );

    const response = await app.handle(
      new Request('http://localhost/auth/logout', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ refreshToken: 12345 }),
      })
    );

    expect(response.status).toBe(422);
  });

  it('rejects non-string refreshToken in /auth/refresh body with 422', async () => {
    const app = new Elysia().use(
      authRoutes({ authService: createMockAuthService() })
    );

    const response = await app.handle(
      new Request('http://localhost/auth/refresh', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ refreshToken: { nested: true } }),
      })
    );

    expect(response.status).toBe(422);
  });

  it('accepts valid /auth/logout and /auth/refresh bodies', async () => {
    const app = new Elysia().use(
      authRoutes({ authService: createMockAuthService() })
    );

    const logoutRes = await app.handle(
      new Request('http://localhost/auth/logout', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ refreshToken: 'refresh-token' }),
      })
    );
    expect(logoutRes.status).toBe(200);

    const refreshRes = await app.handle(
      new Request('http://localhost/auth/refresh', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ refreshToken: 'refresh-token' }),
      })
    );
    expect(refreshRes.status).toBe(200);
  });

  it('handles register and login success (web cookie vs mobile) and domain errors', async () => {
    const appOk = new Elysia().use(
      authRoutes({ authService: createMockAuthService() })
    );

    const regWeb = await appOk.handle(
      new Request('http://localhost/auth/register', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          name: 'Test',
          email: 'user@example.com',
          password: 'password123',
        }),
      })
    );
    expect(regWeb.status).toBe(200);
    expect(regWeb.headers.get('set-cookie')).toContain('refreshToken=');

    const loginMobile = await appOk.handle(
      new Request('http://localhost/auth/login', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-client-type': 'mobile',
        },
        body: JSON.stringify({
          email: 'user@example.com',
          password: 'password123',
        }),
      })
    );
    expect(loginMobile.status).toBe(200);
    const loginBody = (await loginMobile.json()) as {
      data: { tokens: { refreshToken?: string } };
    };
    expect(loginBody.data.tokens.refreshToken).toBe('refresh-token');

    const appConflict = new Elysia().use(
      authRoutes({
        authService: createMockAuthService({
          register: async () => {
            throw new EmailAlreadyRegisteredError('user@example.com');
          },
          verifyCredentials: async () => {
            throw new InvalidCredentialsError();
          },
        }),
      })
    );
    expect(
      (
        await appConflict.handle(
          new Request('http://localhost/auth/register', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
              name: 'Test',
              email: 'user@example.com',
              password: 'password123',
            }),
          })
        )
      ).status
    ).toBe(409);
    expect(
      (
        await appConflict.handle(
          new Request('http://localhost/auth/login', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
              email: 'user@example.com',
              password: 'wrong',
            }),
          })
        )
      ).status
    ).toBe(401);

    const appLocked = new Elysia().use(
      authRoutes({
        authService: createMockAuthService({
          register: async () => {
            throw new InvalidRegistrationInputError('bad');
          },
          verifyCredentials: async () => {
            throw new AccountLockedError();
          },
        }),
      })
    );
    expect(
      (
        await appLocked.handle(
          new Request('http://localhost/auth/register', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
              name: 'Test',
              email: 'user@example.com',
              password: 'password123',
            }),
          })
        )
      ).status
    ).toBe(400);
    expect(
      (
        await appLocked.handle(
          new Request('http://localhost/auth/login', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
              email: 'user@example.com',
              password: 'password123',
            }),
          })
        )
      ).status
    ).toBe(429);
  });

  it('handles /auth/me, /auth/logout, /auth/logout-all, and /auth/refresh error branches', async () => {
    const token = signJwt({ sub: 'user-1' });
    const appOk = new Elysia().use(
      authRoutes({ authService: createMockAuthService() })
    );

    expect(
      (await appOk.handle(new Request('http://localhost/auth/me'))).status
    ).toBe(401);
    expect(
      (
        await appOk.handle(
          new Request('http://localhost/auth/me', {
            headers: { authorization: `Bearer ${token}` },
          })
        )
      ).status
    ).toBe(200);
    expect(
      (
        await appOk.handle(
          new Request('http://localhost/auth/logout-all', {
            method: 'POST',
            headers: { authorization: `Bearer ${token}` },
          })
        )
      ).status
    ).toBe(200);
    expect(
      (
        await appOk.handle(
          new Request('http://localhost/auth/logout', { method: 'POST' })
        )
      ).status
    ).toBe(400);
    expect(
      (
        await appOk.handle(
          new Request('http://localhost/auth/refresh', { method: 'POST' })
        )
      ).status
    ).toBe(401);

    const appErrors = new Elysia().use(
      authRoutes({
        authService: createMockAuthService({
          getUserProfile: async () => {
            throw new UserNotFoundError();
          },
          logoutAll: async () => {
            throw new UnauthorizedError();
          },
          refresh: async () => {
            throw new UnauthorizedError('revoked');
          },
        }),
      })
    );
    expect(
      (
        await appErrors.handle(
          new Request('http://localhost/auth/me', {
            headers: { authorization: `Bearer ${token}` },
          })
        )
      ).status
    ).toBe(404);
    expect(
      (
        await appErrors.handle(
          new Request('http://localhost/auth/logout-all', {
            method: 'POST',
            headers: { authorization: `Bearer ${token}` },
          })
        )
      ).status
    ).toBe(401);
    expect(
      (
        await appErrors.handle(
          new Request('http://localhost/auth/refresh', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ refreshToken: 'tok' }),
          })
        )
      ).status
    ).toBe(401);
  });
});
