import {
  MagangHubSsoError,
  MagangHubTimeoutError,
  type MagangHubEndpointId,
  type MagangHubSession,
  type MagangHubSsoStep,
} from '@repo/contracts';
import { CookieJar } from './cookie-jar';
import {
  fetchWithTimeout,
  readResponsePayload,
  type ResolvedMagangHubConfig,
} from './http-transport';

export interface SsoCredentialsInput {
  username: string;
  password: string;
}

const MAX_REDIRECT_HOPS = 10;

export async function executeKemnakerSso(
  config: ResolvedMagangHubConfig,
  credentials: SsoCredentialsInput
): Promise<MagangHubSession> {
  const jar = new CookieJar();

  const { ssoUrl, state } = await initiateSso(config, jar);
  const { csrfToken, pageUrl } = await fetchSsoPageAndCsrf(config, jar, ssoUrl);
  const redirectUri = await submitSsoCredentials(
    config,
    jar,
    credentials,
    csrfToken,
    pageUrl
  );
  const { code, resolvedState } = await followOAuthRedirect(
    config,
    jar,
    redirectUri,
    state
  );

  return exchangeCallbackCode(config, jar, code, resolvedState);
}

async function initiateSso(
  config: ResolvedMagangHubConfig,
  jar: CookieJar
): Promise<{ ssoUrl: string; state: string }> {
  const url = `${config.monevApiBaseUrl}/auth/login`;
  const response = await runSsoFetch(
    config,
    url,
    {
      method: 'GET',
      headers: {
        'X-Requested-With': 'XMLHttpRequest',
        Accept: 'application/json',
        Referer: `${config.webOrigin}/`,
        Origin: config.webOrigin,
      },
    },
    'init',
    'ssoInit'
  );
  jar.capture(response.headers, url);

  const payload = await readResponsePayload(response);
  if (!response.ok) {
    throw new MagangHubSsoError(
      'init',
      `Failed to initiate Kemnaker SSO (${response.status})`,
      {
        statusCode: response.status,
        endpoint: 'ssoInit',
        responseBody: payload,
      }
    );
  }

  const ssoUrl = extractSsoUrl(payload);
  if (!ssoUrl) {
    throw new MagangHubSsoError('init', 'Missing sso_url in init response', {
      statusCode: response.status,
      endpoint: 'ssoInit',
      responseBody: payload,
    });
  }

  const state = readQueryParam(ssoUrl, 'state');
  if (!state) {
    throw new MagangHubSsoError('init', 'Missing OAuth state in sso_url', {
      statusCode: response.status,
      endpoint: 'ssoInit',
      responseBody: payload,
    });
  }

  return { ssoUrl, state };
}

async function fetchSsoPageAndCsrf(
  config: ResolvedMagangHubConfig,
  jar: CookieJar,
  ssoUrl: string
): Promise<{ csrfToken: string; pageUrl: string }> {
  const { response, finalUrl } = await fetchManualRedirects(
    config,
    jar,
    ssoUrl,
    'sso_page',
    'ssoPage'
  );

  if (!response || !response.ok) {
    throw new MagangHubSsoError(
      'sso_page',
      `Failed to load Kemnaker SSO page (${response?.status ?? 'unknown'})`,
      { statusCode: response?.status, endpoint: 'ssoPage' }
    );
  }

  const html = await response.text();
  const csrfToken = extractCsrfToken(html);
  if (!csrfToken) {
    throw new MagangHubSsoError(
      'csrf',
      'Missing CSRF token on Kemnaker SSO login page',
      { statusCode: response.status, endpoint: 'ssoPage' }
    );
  }

  return { csrfToken, pageUrl: finalUrl };
}

async function submitSsoCredentials(
  config: ResolvedMagangHubConfig,
  jar: CookieJar,
  credentials: SsoCredentialsInput,
  csrfToken: string,
  refererUrl: string
): Promise<string> {
  const url = `${config.kemnakerSsoBaseUrl}/auth/login`;
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
    'X-CSRF-TOKEN': csrfToken,
    'X-Requested-With': 'XMLHttpRequest',
    Origin: config.kemnakerSsoBaseUrl,
    Referer: refererUrl,
  };
  const cookieHeader = jar.toHeader(url);
  if (cookieHeader) {
    headers.Cookie = cookieHeader;
  }

  const response = await runSsoFetch(
    config,
    url,
    {
      method: 'POST',
      redirect: 'manual',
      headers,
      body: JSON.stringify({
        username: credentials.username,
        password: credentials.password,
      }),
    },
    'credentials',
    'ssoLogin'
  );
  jar.capture(response.headers, url);

  const location = response.headers.get('location');
  if (isRedirectStatus(response.status) && location) {
    return new URL(location, url).toString();
  }

  const payload = await readResponsePayload(response);
  if (!response.ok) {
    throw new MagangHubSsoError(
      'credentials',
      `Kemnaker SSO credential submission failed (${response.status})`,
      {
        statusCode: response.status,
        endpoint: 'ssoLogin',
        responseBody: payload,
      }
    );
  }

  const redirectUri = extractRedirectUri(payload);
  if (!redirectUri) {
    throw new MagangHubSsoError(
      'credentials',
      'Missing redirect_uri in Kemnaker SSO login response',
      {
        statusCode: response.status,
        endpoint: 'ssoLogin',
        responseBody: payload,
      }
    );
  }

  return new URL(redirectUri, config.kemnakerSsoBaseUrl).toString();
}

async function followOAuthRedirect(
  config: ResolvedMagangHubConfig,
  jar: CookieJar,
  redirectUri: string,
  initialState: string
): Promise<{ code: string; resolvedState: string }> {
  const { response, finalUrl } = await fetchManualRedirects(
    config,
    jar,
    redirectUri,
    'redirect',
    'ssoRedirect',
    (url) => readQueryParam(url, 'code') !== null
  );

  const code = readQueryParam(finalUrl, 'code');
  if (!code) {
    throw new MagangHubSsoError(
      'redirect',
      `Missing OAuth authorization code (status ${response?.status ?? 'unknown'})`,
      { statusCode: response?.status, endpoint: 'ssoRedirect' }
    );
  }

  return {
    code,
    resolvedState: readQueryParam(finalUrl, 'state') ?? initialState,
  };
}

async function exchangeCallbackCode(
  config: ResolvedMagangHubConfig,
  jar: CookieJar,
  code: string,
  state: string
): Promise<MagangHubSession> {
  const url = new URL(`${config.monevApiBaseUrl}/auth/login/callback`);
  url.searchParams.set('code', code);
  url.searchParams.set('state', state);

  const headers: Record<string, string> = {
    Accept: 'application/json',
    Origin: config.webOrigin,
    Referer: `${config.webOrigin}/`,
  };
  const cookieHeader = jar.toHeader(url.toString());
  if (cookieHeader) {
    headers.Cookie = cookieHeader;
  }

  const response = await runSsoFetch(
    config,
    url.toString(),
    { method: 'GET', headers },
    'callback',
    'ssoCallback'
  );
  const payload = await readResponsePayload(response);

  if (!response.ok) {
    throw new MagangHubSsoError(
      'callback',
      `Failed to exchange OAuth callback code (${response.status})`,
      {
        statusCode: response.status,
        endpoint: 'ssoCallback',
        responseBody: payload,
      }
    );
  }

  const accessToken = extractAccessToken(payload);
  if (!accessToken) {
    throw new MagangHubSsoError(
      'callback',
      'Missing access_token in callback response',
      {
        statusCode: response.status,
        endpoint: 'ssoCallback',
        responseBody: payload,
      }
    );
  }

  const expiresAt = extractExpiresAt(payload);
  return expiresAt ? { accessToken, expiresAt } : { accessToken };
}

async function fetchManualRedirects(
  config: ResolvedMagangHubConfig,
  jar: CookieJar,
  initialUrl: string,
  step: MagangHubSsoStep,
  endpoint: MagangHubEndpointId,
  stopOnUrl?: (url: string) => boolean
): Promise<{ response: Response | null; finalUrl: string }> {
  let currentUrl = initialUrl;

  for (let hop = 0; hop < MAX_REDIRECT_HOPS; hop += 1) {
    if (stopOnUrl?.(currentUrl)) {
      return { response: null, finalUrl: currentUrl };
    }

    const headers: Record<string, string> = {};
    const cookieHeader = jar.toHeader(currentUrl);
    if (cookieHeader) {
      headers.Cookie = cookieHeader;
    }

    const response = await runSsoFetch(
      config,
      currentUrl,
      { method: 'GET', redirect: 'manual', headers },
      step,
      endpoint
    );
    jar.capture(response.headers, currentUrl);

    const location = response.headers.get('location');
    if (isRedirectStatus(response.status) && location) {
      currentUrl = new URL(location, currentUrl).toString();
      continue;
    }

    return { response, finalUrl: currentUrl };
  }

  throw new MagangHubSsoError(step, 'Exceeded maximum redirect hops', {
    endpoint,
  });
}

async function runSsoFetch(
  config: ResolvedMagangHubConfig,
  url: string,
  init: RequestInit,
  step: MagangHubSsoStep,
  endpoint: MagangHubEndpointId
): Promise<Response> {
  try {
    return await fetchWithTimeout(config, url, init, endpoint);
  } catch (error) {
    if (
      error instanceof MagangHubTimeoutError ||
      error instanceof MagangHubSsoError
    ) {
      throw error;
    }
    throw new MagangHubSsoError(step, `Network error during SSO step ${step}`, {
      endpoint,
      cause: error,
    });
  }
}

function isRedirectStatus(status: number): boolean {
  return status >= 300 && status < 400;
}

function readQueryParam(rawUrl: string, name: string): string | null {
  try {
    const value = new URL(rawUrl).searchParams.get(name);
    return value && value.length > 0 ? value : null;
  } catch {
    return null;
  }
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null
    ? (value as Record<string, unknown>)
    : null;
}

function readNonEmptyString(value: unknown): string | null {
  return typeof value === 'string' && value.length > 0 ? value : null;
}

function extractSsoUrl(payload: unknown): string | null {
  const direct = readNonEmptyString(payload);
  if (direct) {
    return direct;
  }
  const record = asRecord(payload);
  if (!record) {
    return null;
  }
  return (
    readNonEmptyString(record.sso_url) ??
    readNonEmptyString(asRecord(record.data)?.sso_url)
  );
}

function extractRedirectUri(payload: unknown): string | null {
  const record = asRecord(payload);
  if (!record) {
    return null;
  }
  return (
    readNonEmptyString(asRecord(record.data)?.redirect_uri) ??
    readNonEmptyString(record.redirect_uri)
  );
}

function extractAccessToken(payload: unknown): string | null {
  const record = asRecord(payload);
  if (!record) {
    return null;
  }
  const data = asRecord(record.data);
  return (
    readNonEmptyString(record.access_token) ??
    readNonEmptyString(data?.access_token) ??
    readNonEmptyString(record.accessToken) ??
    readNonEmptyString(data?.accessToken)
  );
}

function extractExpiresAt(payload: unknown): string | null {
  const record = asRecord(payload);
  if (!record) {
    return null;
  }
  const data = asRecord(record.data);
  return (
    readNonEmptyString(record.expires_at) ??
    readNonEmptyString(data?.expires_at) ??
    readNonEmptyString(record.expiresAt) ??
    readNonEmptyString(data?.expiresAt)
  );
}

function extractCsrfToken(html: string): string | null {
  const metaFirst = html.match(
    /<meta[^>]*name=["']csrf-token["'][^>]*content=["']([^"']+)["'][^>]*>/i
  );
  if (metaFirst?.[1]) {
    return metaFirst[1];
  }
  const metaReversed = html.match(
    /<meta[^>]*content=["']([^"']+)["'][^>]*name=["']csrf-token["'][^>]*>/i
  );
  if (metaReversed?.[1]) {
    return metaReversed[1];
  }
  const hiddenInput = html.match(
    /<input[^>]*name=["']_token["'][^>]*value=["']([^"']+)["'][^>]*>/i
  );
  return hiddenInput?.[1] ?? null;
}
