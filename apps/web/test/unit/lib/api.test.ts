import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api, getAccessToken, setAccessToken } from '@/lib/api';

describe('api client', () => {
  beforeEach(() => {
    setAccessToken(null);
    vi.restoreAllMocks();
  });

  afterEach(() => {
    setAccessToken(null);
    vi.restoreAllMocks();
  });

  it('includes credentials: include on outgoing requests', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(
      async () =>
        new Response(JSON.stringify({ status: 'ok' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
    );

    await api.health.get();

    expect(fetchSpy).toHaveBeenCalled();
    const firstCall = fetchSpy.mock.calls[0];
    if (!firstCall) {
      throw new Error('expected fetch to have been called');
    }
    const [, init] = firstCall;
    expect(init).toHaveProperty('credentials', 'include');
  });

  it('sends Authorization header when access token is set and preserves custom headers', async () => {
    setAccessToken('my-secret-token');

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(
      async () =>
        new Response(JSON.stringify({ status: 'ok' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
    );

    await api.health.get({
      $headers: { 'x-custom': 'from-headers' },
    });

    const firstInit = fetchSpy.mock.calls[0]?.[1];
    expect(firstInit?.headers).toMatchObject({
      authorization: 'Bearer my-secret-token',
      'x-custom': 'from-headers',
    });
  });

  it('refreshes expired token on 401 and retries the original request', async () => {
    setAccessToken('expired-token');

    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async (input) => {
        const url =
          typeof input === 'string'
            ? input
            : input instanceof URL
              ? input.toString()
              : input.url;

        if (url.includes('/auth/refresh')) {
          return new Response(
            JSON.stringify({ tokens: { accessToken: 'fresh-token' } }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          );
        }

        if (url.includes('/health')) {
          const authCalls = fetchSpy.mock.calls.filter(([u]) =>
            String(u).includes('/health')
          ).length;
          if (authCalls === 1) {
            return new Response(JSON.stringify({ error: 'Unauthorized' }), {
              status: 401,
              headers: { 'Content-Type': 'application/json' },
            });
          }
          return new Response(JSON.stringify({ status: 'ok' }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          });
        }

        return new Response(null, { status: 404 });
      });

    const res = await api.health.get();

    expect(res.data).toEqual({ status: 'ok' });
    expect(getAccessToken()).toBe('fresh-token');
    expect(fetchSpy).toHaveBeenCalledTimes(3);
  });

  it('clears access token when silent refresh fails with network error or non-ok status', async () => {
    setAccessToken(null);
    vi.spyOn(globalThis, 'fetch').mockRejectedValueOnce(
      new Error('Network down')
    );
    // Second call is the actual /health request after failed silent refresh
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ status: 'ok' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    );

    await api.health.get();
    expect(getAccessToken()).toBeNull();
  });

  it('passes through direct /auth/refresh calls without recursive refresh', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ data: { accessToken: 'direct-tok' } }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    );

    await api.auth.refresh.post({});
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(fetchSpy.mock.calls[0]?.[1]).toHaveProperty(
      'credentials',
      'include'
    );
  });
});
