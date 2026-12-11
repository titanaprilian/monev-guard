import { describe, expect, it } from 'vitest';
import {
  MAGANGHUB_DEFAULT_URLS,
  MAGANGHUB_ENDPOINTS,
  MagangHubApiError,
  MagangHubSsoError,
  MagangHubTimeoutError,
  MagangHubUnauthorizedError,
  type MagangHubSsoStep,
} from '@repo/contracts';
import { createMagangHubClient } from '../../../src/modules/maganghub';

interface RecordedRequest {
  url: string;
  method: string;
  headers: Headers;
  body: string | undefined;
  redirect: RequestRedirect | undefined;
  signal: AbortSignal | null | undefined;
}

type MockHandler = (
  req: RecordedRequest,
  index: number
) => Response | Promise<Response>;

function createMockFetch(handler: MockHandler) {
  const requests: RecordedRequest[] = [];

  const mockFetch = (async (
    input: string | URL | Request,
    init?: RequestInit
  ): Promise<Response> => {
    const url =
      typeof input === 'string'
        ? input
        : input instanceof URL
          ? input.toString()
          : input.url;
    const headers = new Headers(init?.headers);
    const recorded: RecordedRequest = {
      url,
      method: init?.method ?? 'GET',
      headers,
      body: typeof init?.body === 'string' ? init.body : undefined,
      redirect: init?.redirect,
      signal: init?.signal,
    };
    const index = requests.length;
    requests.push(recorded);
    return handler(recorded, index);
  }) as typeof fetch;

  return { mockFetch, requests };
}

function reqAt(requests: RecordedRequest[], index: number): RecordedRequest {
  const req = requests[index];
  if (!req) {
    throw new Error(`Expected recorded request at index ${index}`);
  }
  return req;
}

function makeResponse(
  body: string | Record<string, unknown> | null,
  init: {
    status?: number;
    headers?: Record<string, string | string[]>;
  } = {}
): Response {
  const headers = new Headers();
  for (const [key, value] of Object.entries(init.headers ?? {})) {
    if (Array.isArray(value)) {
      for (const item of value) {
        headers.append(key, item);
      }
    } else {
      headers.set(key, value);
    }
  }

  const textBody =
    body === null
      ? null
      : typeof body === 'string'
        ? body
        : JSON.stringify(body);

  return new Response(textBody, {
    status: init.status ?? 200,
    headers,
  });
}

function createHappyPathHandler(
  urls: {
    apiBase?: string;
    authBase?: string;
    webOrigin?: string;
  } = {},
  options: {
    nestedToken?: boolean;
  } = {}
): MockHandler {
  const apiBase = urls.apiBase ?? MAGANGHUB_DEFAULT_URLS.monevApi;
  const authBase = urls.authBase ?? MAGANGHUB_DEFAULT_URLS.kemnakerSso;
  const webOrigin = urls.webOrigin ?? MAGANGHUB_DEFAULT_URLS.webOrigin;

  return (req, index) => {
    if (index === 0) {
      return makeResponse(
        {
          sso_url: `${authBase}/login?client_id=monev&state=state-123`,
        },
        {
          status: 201,
          headers: {
            'set-cookie': [
              'monev_oauth_state=state-cookie; Path=/; HttpOnly; Secure; SameSite=Lax',
              'acw_tc=api-edge; Path=/; HttpOnly',
            ],
          },
        }
      );
    }
    if (index === 1) {
      return makeResponse(
        '<html><head><meta name="csrf-token" content="csrf-abc"></head><body></body></html>',
        {
          headers: {
            'set-cookie': [
              'kemnaker_session=sess-1; Path=/; HttpOnly',
              'XSRF-TOKEN=xsrf-1; Path=/',
            ],
          },
        }
      );
    }
    if (index === 2) {
      return makeResponse(
        {
          data: {
            redirect_uri: `${authBase}/oauth/authorize?client_id=monev&state=state-123`,
          },
        },
        {
          headers: {
            'set-cookie': [
              'kemnaker_session=sess-2; Path=/; HttpOnly',
              'acw_tc=account-edge; Path=/; HttpOnly',
            ],
          },
        }
      );
    }
    if (index === 3) {
      return makeResponse(null, {
        status: 302,
        headers: {
          location: `${authBase}/oauth/consent?step=2`,
          'set-cookie': 'oauth_hop=hop-1; Path=/',
        },
      });
    }
    if (index === 4) {
      return makeResponse(null, {
        status: 302,
        headers: {
          location: `${webOrigin}/auth/callback?code=oauth-code-999&state=state-123`,
        },
      });
    }
    if (index === 5) {
      const payload = options.nestedToken
        ? { data: { access_token: 'bearer-nested-jwt' } }
        : {
            access_token: 'bearer-top-jwt',
            expires_at: '2026-12-31T00:00:00Z',
          };
      return makeResponse(payload);
    }
    throw new Error(`Unexpected request #${index} to ${req.url} (${apiBase})`);
  };
}

describe('createMagangHubClient — Kemnaker SSO', () => {
  it('completes the 5-step SSO flow with cookie persistence across redirects and returns accessToken', async () => {
    const { mockFetch, requests } = createMockFetch(createHappyPathHandler());
    const client = createMagangHubClient({ fetch: mockFetch });

    const session = await client.loginWithSso({
      username: 'user@example.com',
      password: 'secret-password',
    });

    expect(session).toEqual({
      accessToken: 'bearer-top-jwt',
      expiresAt: '2026-12-31T00:00:00Z',
    });

    expect(requests).toHaveLength(6);

    const req0 = reqAt(requests, 0);
    expect(req0.url).toBe(`${MAGANGHUB_DEFAULT_URLS.monevApi}/auth/login`);
    expect(req0.headers.get('x-requested-with')).toBe('XMLHttpRequest');
    expect(req0.headers.get('accept')).toBe('application/json');
    expect(req0.headers.get('referer')).toBe(
      `${MAGANGHUB_DEFAULT_URLS.webOrigin}/`
    );

    const req1 = reqAt(requests, 1);
    expect(req1.url).toBe(
      `${MAGANGHUB_DEFAULT_URLS.kemnakerSso}/login?client_id=monev&state=state-123`
    );
    expect(req1.redirect).toBe('manual');
    expect(req1.headers.get('cookie')).toBeNull();

    const req2 = reqAt(requests, 2);
    expect(req2.url).toBe(`${MAGANGHUB_DEFAULT_URLS.kemnakerSso}/auth/login`);
    expect(req2.method).toBe('POST');
    expect(req2.headers.get('x-csrf-token')).toBe('csrf-abc');
    expect(req2.headers.get('x-requested-with')).toBe('XMLHttpRequest');
    expect(req2.headers.get('origin')).toBe(MAGANGHUB_DEFAULT_URLS.kemnakerSso);
    expect(req2.headers.get('cookie')).toContain('kemnaker_session=sess-1');
    expect(req2.headers.get('cookie')).toContain('XSRF-TOKEN=xsrf-1');
    expect(req2.headers.get('cookie')).not.toContain('monev_oauth_state');
    expect(req2.headers.get('cookie')).not.toContain('acw_tc=api-edge');
    expect(JSON.parse(req2.body ?? '{}')).toEqual({
      username: 'user@example.com',
      password: 'secret-password',
    });

    const req3 = reqAt(requests, 3);
    expect(req3.headers.get('cookie')).toContain('kemnaker_session=sess-2');
    expect(req3.headers.get('cookie')).toContain('XSRF-TOKEN=xsrf-1');

    const req4 = reqAt(requests, 4);
    expect(req4.url).toBe(
      `${MAGANGHUB_DEFAULT_URLS.kemnakerSso}/oauth/consent?step=2`
    );
    expect(req4.headers.get('cookie')).toContain('kemnaker_session=sess-2');
    expect(req4.headers.get('cookie')).toContain('oauth_hop=hop-1');

    const req5 = reqAt(requests, 5);
    expect(req5.url).toBe(
      `${MAGANGHUB_DEFAULT_URLS.monevApi}/auth/login/callback?code=oauth-code-999&state=state-123`
    );
    expect(req5.headers.get('cookie')).toContain(
      'monev_oauth_state=state-cookie'
    );
    expect(req5.headers.get('cookie')).toContain('acw_tc=api-edge');
    expect(req5.headers.get('cookie')).not.toContain('acw_tc=account-edge');
    expect(req5.headers.get('cookie')).not.toContain('kemnaker_session');
  });

  it('extracts accessToken from nested data.access_token and supports login({ email, password })', async () => {
    const { mockFetch } = createMockFetch(
      createHappyPathHandler({}, { nestedToken: true })
    );
    const client = createMagangHubClient({ fetch: mockFetch });

    const session = await client.login({
      email: 'intern@example.com',
      password: 'pw',
    });

    expect(session).toEqual({
      accessToken: 'bearer-nested-jwt',
    });
  });

  it('supports custom base URL overrides (apiBase, authBase, webOrigin)', async () => {
    const customUrls = {
      apiBase: 'http://localhost:4001/api/v1/',
      authBase: 'http://localhost:4002/',
      webOrigin: 'http://localhost:3000/',
    };
    const normalized = {
      apiBase: 'http://localhost:4001/api/v1',
      authBase: 'http://localhost:4002',
      webOrigin: 'http://localhost:3000',
    };

    const { mockFetch, requests } = createMockFetch(
      createHappyPathHandler(normalized)
    );
    const client = createMagangHubClient({
      ...customUrls,
      fetch: mockFetch,
    });

    const session = await client.loginWithSso({
      username: 'custom@example.com',
      password: 'pw',
    });

    expect(session.accessToken).toBe('bearer-top-jwt');
    expect(reqAt(requests, 0).url).toBe(
      'http://localhost:4001/api/v1/auth/login'
    );
    expect(reqAt(requests, 0).headers.get('referer')).toBe(
      'http://localhost:3000/'
    );
    expect(reqAt(requests, 2).url).toBe('http://localhost:4002/auth/login');
    expect(reqAt(requests, 2).headers.get('origin')).toBe(
      'http://localhost:4002'
    );
    expect(reqAt(requests, 5).url).toBe(
      'http://localhost:4001/api/v1/auth/login/callback?code=oauth-code-999&state=state-123'
    );
  });

  it('keeps cookie jars isolated across concurrent loginWithSso calls', async () => {
    const mockFetch = (async (
      input: string | URL | Request,
      init?: RequestInit
    ): Promise<Response> => {
      const url = typeof input === 'string' ? input : input.toString();
      const headers = new Headers(init?.headers);

      if (url.endsWith('/auth/login') && (init?.method ?? 'GET') === 'GET') {
        return makeResponse({
          sso_url: `${MAGANGHUB_DEFAULT_URLS.kemnakerSso}/login?state=s1`,
        });
      }
      if (url.includes('/login?state=s1')) {
        const tag = Math.random().toString(36).slice(2, 8);
        return makeResponse('<meta name="csrf-token" content="csrf">', {
          headers: { 'set-cookie': `sid=${tag}; Path=/` },
        });
      }
      if (url.endsWith('/auth/login') && init?.method === 'POST') {
        const parsed = JSON.parse(String(init.body)) as { username: string };
        const cookie = headers.get('cookie') ?? '';
        return makeResponse({
          data: {
            redirect_uri: `${MAGANGHUB_DEFAULT_URLS.kemnakerSso}/oauth/authorize?user=${parsed.username}&cookie=${encodeURIComponent(cookie)}`,
          },
        });
      }
      if (url.includes('/oauth/authorize')) {
        const parsedUrl = new URL(url);
        const user = parsedUrl.searchParams.get('user');
        return makeResponse(null, {
          status: 302,
          headers: {
            location: `${MAGANGHUB_DEFAULT_URLS.webOrigin}/cb?code=code-${user}&state=s1`,
          },
        });
      }
      if (url.includes('/auth/login/callback')) {
        const code = new URL(url).searchParams.get('code');
        return makeResponse({ access_token: `token-${code}` });
      }
      throw new Error(`Unexpected URL: ${url}`);
    }) as typeof fetch;

    const client = createMagangHubClient({ fetch: mockFetch });
    const [resA, resB] = await Promise.all([
      client.loginWithSso({ username: 'alice', password: 'p1' }),
      client.loginWithSso({ username: 'bob', password: 'p2' }),
    ]);

    expect(resA.accessToken).toBe('token-code-alice');
    expect(resB.accessToken).toBe('token-code-bob');
  });

  it('throws MagangHubTimeoutError when a request aborts on timeout with zero retries', async () => {
    let callCount = 0;
    const mockFetch = ((_input: string | URL | Request, init?: RequestInit) => {
      callCount += 1;
      return new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => {
          const err = new Error('The operation was aborted.');
          err.name = 'AbortError';
          reject(err);
        });
      });
    }) as typeof fetch;

    const client = createMagangHubClient({
      timeoutMs: 25,
      fetch: mockFetch,
    });

    await expect(
      client.loginWithSso({ username: 'u', password: 'p' })
    ).rejects.toBeInstanceOf(MagangHubTimeoutError);
    expect(callCount).toBe(1);
  });

  it.each<{
    step: MagangHubSsoStep;
    handler: MockHandler;
  }>([
    {
      step: 'init',
      handler: () => makeResponse({ message: 'Server error' }, { status: 500 }),
    },
    {
      step: 'sso_page',
      handler: (_req, index) => {
        if (index === 0) {
          return makeResponse({
            sso_url: `${MAGANGHUB_DEFAULT_URLS.kemnakerSso}/login?state=s1`,
          });
        }
        return makeResponse('Unavailable', { status: 503 });
      },
    },
    {
      step: 'csrf',
      handler: (_req, index) => {
        if (index === 0) {
          return makeResponse({
            sso_url: `${MAGANGHUB_DEFAULT_URLS.kemnakerSso}/login?state=s1`,
          });
        }
        return makeResponse('<html><body>No token here</body></html>');
      },
    },
    {
      step: 'credentials',
      handler: (_req, index) => {
        if (index === 0) {
          return makeResponse({
            sso_url: `${MAGANGHUB_DEFAULT_URLS.kemnakerSso}/login?state=s1`,
          });
        }
        if (index === 1) {
          return makeResponse('<meta name="csrf-token" content="csrf-1">');
        }
        return makeResponse(
          { message: 'Invalid credentials' },
          { status: 401 }
        );
      },
    },
    {
      step: 'redirect',
      handler: (_req, index) => {
        if (index === 0) {
          return makeResponse({
            sso_url: `${MAGANGHUB_DEFAULT_URLS.kemnakerSso}/login?state=s1`,
          });
        }
        if (index === 1) {
          return makeResponse('<meta name="csrf-token" content="csrf-1">');
        }
        if (index === 2) {
          return makeResponse({
            data: {
              redirect_uri: `${MAGANGHUB_DEFAULT_URLS.kemnakerSso}/oauth/authorize`,
            },
          });
        }
        return makeResponse('<html>No code redirect</html>', { status: 200 });
      },
    },
    {
      step: 'callback',
      handler: (_req, index) => {
        if (index === 0) {
          return makeResponse({
            sso_url: `${MAGANGHUB_DEFAULT_URLS.kemnakerSso}/login?state=s1`,
          });
        }
        if (index === 1) {
          return makeResponse('<meta name="csrf-token" content="csrf-1">');
        }
        if (index === 2) {
          return makeResponse({
            data: {
              redirect_uri: `${MAGANGHUB_DEFAULT_URLS.kemnakerSso}/oauth/authorize`,
            },
          });
        }
        if (index === 3) {
          return makeResponse(null, {
            status: 302,
            headers: {
              location: `${MAGANGHUB_DEFAULT_URLS.webOrigin}/cb?code=c1&state=s1`,
            },
          });
        }
        return makeResponse({ error: 'invalid_grant' }, { status: 400 });
      },
    },
  ])(
    'throws MagangHubSsoError tagged with step="$step" on failure',
    async ({ step, handler }) => {
      const { mockFetch } = createMockFetch(handler);
      const client = createMagangHubClient({ fetch: mockFetch });

      let caught: unknown;
      try {
        await client.loginWithSso({ username: 'u', password: 'p' });
      } catch (err) {
        caught = err;
      }

      expect(caught).toBeInstanceOf(MagangHubSsoError);
      expect((caught as MagangHubSsoError).step).toBe(step);
    }
  );
});

describe('createMagangHubClient — Authenticated HTTP Transport', () => {
  it('sends Bearer authorization, Origin, Referer, and Accept headers and parses JSON response', async () => {
    const { mockFetch, requests } = createMockFetch(() =>
      makeResponse({ data: { serverTime: '2026-12-10T12:00:00Z' } })
    );
    const client = createMagangHubClient({ fetch: mockFetch });

    const res = await client.request<{ data: { serverTime: string } }>(
      MAGANGHUB_ENDPOINTS.getSystemTime,
      { accessToken: 'my-token' }
    );

    const req0 = reqAt(requests, 0);
    expect(res).toEqual({ data: { serverTime: '2026-12-10T12:00:00Z' } });
    expect(req0.url).toBe(`${MAGANGHUB_DEFAULT_URLS.monevApi}/system/time`);
    expect(req0.headers.get('authorization')).toBe('Bearer my-token');
    expect(req0.headers.get('origin')).toBe(MAGANGHUB_DEFAULT_URLS.webOrigin);
    expect(req0.headers.get('referer')).toBe(
      `${MAGANGHUB_DEFAULT_URLS.webOrigin}/`
    );
    expect(req0.headers.get('accept')).toBe('application/json');
  });

  it('throws MagangHubUnauthorizedError on 401/403 and MagangHubApiError on other errors', async () => {
    const { mockFetch: fetch401 } = createMockFetch(() =>
      makeResponse({ message: 'Expired' }, { status: 401 })
    );
    const client401 = createMagangHubClient({ fetch: fetch401 });
    await expect(
      client401.request(MAGANGHUB_ENDPOINTS.getProfile, { accessToken: 'bad' })
    ).rejects.toBeInstanceOf(MagangHubUnauthorizedError);

    const { mockFetch: fetch500 } = createMockFetch(() =>
      makeResponse({ message: 'Upstream down' }, { status: 502 })
    );
    const client500 = createMagangHubClient({ fetch: fetch500 });
    await expect(
      client500.request(MAGANGHUB_ENDPOINTS.getProfile, { accessToken: 'ok' })
    ).rejects.toBeInstanceOf(MagangHubApiError);
  });
});
