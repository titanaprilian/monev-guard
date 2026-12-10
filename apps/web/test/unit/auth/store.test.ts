import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderHook } from '../../utils';
import { setAccessToken, getAccessToken } from '@/lib/api';
import { ensureAuth, ensureRole, useAuth } from '@/modules/auth';
import { useAuthStore } from '@/modules/auth/internal/store';
import type { User } from '@repo/contracts';

const mockUser: User = {
  id: 'user-123',
  email: 'test@example.com',
  name: 'Test User',
  role: 'user',
  createdAt: new Date(),
};

describe('useAuthStore - logoutAll', () => {
  beforeEach(() => {
    localStorage.clear();
    setAccessToken('valid-access-token');
    useAuthStore.setState({
      user: mockUser,
      isAuthenticated: true,
      isLoading: false,
      error: null,
    });
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('calls /auth/logout-all endpoint, clears accessToken, and resets auth state to false/null', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async (input, init) => {
        const url =
          typeof input === 'string'
            ? input
            : input instanceof URL
              ? input.toString()
              : input.url;
        const method = init?.method?.toUpperCase() || 'GET';

        if (url.includes('/auth/logout-all') && method === 'POST') {
          return new Response(JSON.stringify({ data: { success: true } }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          });
        }

        return new Response(JSON.stringify({ status: 'ok' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      });

    await useAuthStore.getState().logoutAll();

    const logoutAllCalls = fetchSpy.mock.calls.filter(([input, init]) => {
      const url =
        typeof input === 'string'
          ? input
          : input instanceof URL
            ? input.toString()
            : input.url;
      const method = init?.method?.toUpperCase() || 'GET';
      return url.includes('/auth/logout-all') && method === 'POST';
    });

    expect(logoutAllCalls.length).toBe(1);
    expect(getAccessToken()).toBeNull();
    expect(useAuthStore.getState().user).toBeNull();
    expect(useAuthStore.getState().isAuthenticated).toBe(false);
    expect(useAuthStore.getState().isLoading).toBe(false);
    expect(useAuthStore.getState().error).toBeNull();
  });

  it('gracefully clears session even if /auth/logout-all network request fails', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async (input, init) => {
        const url =
          typeof input === 'string'
            ? input
            : input instanceof URL
              ? input.toString()
              : input.url;
        const method = init?.method?.toUpperCase() || 'GET';

        if (url.includes('/auth/logout-all') && method === 'POST') {
          return new Response(
            JSON.stringify({ error: { message: 'Internal Server Error' } }),
            { status: 500, headers: { 'Content-Type': 'application/json' } }
          );
        }

        return new Response(JSON.stringify({ status: 'ok' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      });

    await useAuthStore.getState().logoutAll();

    const logoutAllCalls = fetchSpy.mock.calls.filter(([input, init]) => {
      const url =
        typeof input === 'string'
          ? input
          : input instanceof URL
            ? input.toString()
            : input.url;
      const method = init?.method?.toUpperCase() || 'GET';
      return url.includes('/auth/logout-all') && method === 'POST';
    });

    expect(logoutAllCalls.length).toBe(1);
    expect(getAccessToken()).toBeNull();
    expect(useAuthStore.getState().user).toBeNull();
    expect(useAuthStore.getState().isAuthenticated).toBe(false);
    expect(useAuthStore.getState().isLoading).toBe(false);
    expect(useAuthStore.getState().error).toBeNull();
  });

  it('gracefully clears session even if /auth/logout-all network request throws an exception', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(
      new TypeError('Failed to fetch')
    );

    await useAuthStore.getState().logoutAll();

    expect(getAccessToken()).toBeNull();
    expect(useAuthStore.getState().user).toBeNull();
    expect(useAuthStore.getState().isAuthenticated).toBe(false);
    expect(useAuthStore.getState().isLoading).toBe(false);
    expect(useAuthStore.getState().error).toBeNull();
  });

  it('exposes logoutAll through useAuth hook', () => {
    const { result } = renderHook(() => useAuth());
    expect(typeof result.current.logoutAll).toBe('function');
  });
});

describe('useAuthStore - checkAuth, login, and role helpers', () => {
  beforeEach(() => {
    localStorage.clear();
    setAccessToken(null);
    useAuthStore.setState({
      user: null,
      isAuthenticated: false,
      isLoading: false,
      error: null,
    });
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('checkAuth populates user and sets isAuthenticated when /auth/me succeeds', async () => {
    setAccessToken('valid-access-token');
    const createdAt = '2026-01-01T00:00:00.000Z';
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          data: {
            id: 'user-123',
            email: 'test@example.com',
            name: 'Test User',
            role: 'admin',
            createdAt,
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );

    await useAuthStore.getState().checkAuth();

    const state = useAuthStore.getState();
    expect(state.isAuthenticated).toBe(true);
    expect(state.user).toEqual({
      id: 'user-123',
      email: 'test@example.com',
      name: 'Test User',
      role: 'admin',
      createdAt: new Date(createdAt),
    });
    expect(state.error).toBeNull();
  });

  it('login stores user and accessToken on success', async () => {
    const createdAt = '2026-01-01T00:00:00.000Z';
    vi.spyOn(globalThis, 'fetch').mockImplementation(
      async () =>
        new Response(
          JSON.stringify({
            data: {
              id: 'user-123',
              email: 'test@example.com',
              name: 'Test User',
              role: 'user',
              createdAt,
              user: {
                id: 'user-123',
                email: 'test@example.com',
                name: 'Test User',
                role: 'user',
                createdAt,
              },
              tokens: { accessToken: 'new-access-token' },
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
    );

    const ok = await useAuthStore
      .getState()
      .login({ email: 'test@example.com', password: 'password123' });

    expect(ok).toBe(true);
    expect(getAccessToken()).toBe('new-access-token');
    expect(useAuthStore.getState().isAuthenticated).toBe(true);
    expect(useAuthStore.getState().user?.email).toBe('test@example.com');
  });

  it('login extracts nested error.message on API error', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(
      async () =>
        new Response(
          JSON.stringify({
            error: {
              code: 'INVALID_CREDENTIALS',
              message: 'invalid email or password',
            },
          }),
          { status: 401, headers: { 'Content-Type': 'application/json' } }
        )
    );

    const ok = await useAuthStore
      .getState()
      .login({ email: 'test@example.com', password: 'wrong' });

    expect(ok).toBe(false);
    expect(useAuthStore.getState().isAuthenticated).toBe(false);
    expect(useAuthStore.getState().error).toBe('invalid email or password');
  });

  it('exposes isAdmin, isRegularUser, and hasRole on useAuth and ensureRole for route guards', async () => {
    useAuthStore.setState({
      user: { ...mockUser, role: 'admin' },
      isAuthenticated: true,
    });

    const { result } = renderHook(() => useAuth());
    expect(result.current.isAdmin).toBe(true);
    expect(result.current.isRegularUser).toBe(false);
    expect(result.current.hasRole('admin')).toBe(true);
    expect(result.current.hasRole('user')).toBe(false);

    expect(await ensureRole('admin')).toBe(true);
    expect(await ensureRole('user')).toBe(false);

    useAuthStore.setState({
      user: { ...mockUser, role: 'user' },
      isAuthenticated: true,
    });
    expect(await ensureRole('admin')).toBe(false);
    expect(await ensureRole('user')).toBe(true);

    useAuthStore.setState({
      user: null,
      isAuthenticated: false,
    });
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ error: { message: 'Unauthorized' } }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      })
    );
    expect(await ensureRole('user')).toBe(false);
  });

  it('ensureAuth checks auth when unauthenticated and returns updated auth state', async () => {
    setAccessToken('valid-access-token');
    const createdAt = new Date().toISOString();
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          data: {
            id: 'user-789',
            email: 'session@example.com',
            name: 'Session User',
            createdAt,
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );

    const isAuthed = await ensureAuth();

    expect(isAuthed).toBe(true);
    expect(useAuthStore.getState().user?.id).toBe('user-789');
  });

  it('ensureAuth skips checkAuth when already authenticated', async () => {
    useAuthStore.setState({ user: mockUser, isAuthenticated: true });
    const fetchSpy = vi.spyOn(globalThis, 'fetch');

    const isAuthed = await ensureAuth();

    expect(isAuthed).toBe(true);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('checkAuth clears auth state when /auth/me fails or throws', async () => {
    setAccessToken('stale-token');
    useAuthStore.setState({ user: mockUser, isAuthenticated: true });

    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ error: { message: 'Unauthorized' } }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      })
    );

    await useAuthStore.getState().checkAuth();

    expect(getAccessToken()).toBeNull();
    expect(useAuthStore.getState().isAuthenticated).toBe(false);
    expect(useAuthStore.getState().user).toBeNull();

    setAccessToken('stale-token');
    useAuthStore.setState({ user: mockUser, isAuthenticated: true });
    vi.spyOn(globalThis, 'fetch').mockRejectedValueOnce(
      new Error('Network offline')
    );

    await useAuthStore.getState().checkAuth();

    expect(getAccessToken()).toBeNull();
    expect(useAuthStore.getState().isAuthenticated).toBe(false);
    expect(useAuthStore.getState().user).toBeNull();
  });

  it('login handles string error, { message } error, and thrown errors', async () => {
    const responses: Array<Response | Error> = [
      new Response('Plain string error', {
        status: 401,
        headers: { 'Content-Type': 'text/plain' },
      }),
      new Response(JSON.stringify({ message: 'Top-level message' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      }),
      new Response(JSON.stringify({}), {
        status: 500,
        headers: { 'Content-Type': 'application/json' },
      }),
      new Error('Connection refused'),
    ];

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.includes('/auth/refresh')) {
        return new Response(null, { status: 401 });
      }
      const next = responses.shift();
      if (next instanceof Error) {
        throw next;
      }
      return next ?? new Response(null, { status: 500 });
    });

    let ok = await useAuthStore
      .getState()
      .login({ email: 'test@example.com', password: 'wrong' });
    expect(ok).toBe(false);
    expect(useAuthStore.getState().error).toBe('Plain string error');

    ok = await useAuthStore
      .getState()
      .login({ email: 'test@example.com', password: 'wrong' });
    expect(ok).toBe(false);
    expect(useAuthStore.getState().error).toBe('Top-level message');

    ok = await useAuthStore
      .getState()
      .login({ email: 'test@example.com', password: 'wrong' });
    expect(ok).toBe(false);
    expect(useAuthStore.getState().error).toBe('Login failed');

    ok = await useAuthStore
      .getState()
      .login({ email: 'test@example.com', password: 'wrong' });
    expect(ok).toBe(false);
    expect(useAuthStore.getState().error).toBe('Connection refused');
  });

  it('logout clears session on success and when /auth/logout throws', async () => {
    setAccessToken('valid-access-token');
    useAuthStore.setState({ user: mockUser, isAuthenticated: true });

    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ data: { success: true } }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    );

    await useAuthStore.getState().logout();

    expect(getAccessToken()).toBeNull();
    expect(useAuthStore.getState().isAuthenticated).toBe(false);
    expect(useAuthStore.getState().user).toBeNull();

    setAccessToken('valid-access-token');
    useAuthStore.setState({ user: mockUser, isAuthenticated: true });
    vi.spyOn(globalThis, 'fetch').mockRejectedValueOnce(
      new TypeError('Failed to fetch')
    );

    await useAuthStore.getState().logout();

    expect(getAccessToken()).toBeNull();
    expect(useAuthStore.getState().isAuthenticated).toBe(false);
    expect(useAuthStore.getState().user).toBeNull();
  });
});
