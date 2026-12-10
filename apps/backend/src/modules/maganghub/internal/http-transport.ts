import {
  MAGANGHUB_DEFAULT_URLS,
  MagangHubApiError,
  MagangHubTimeoutError,
  MagangHubUnauthorizedError,
  type MagangHubClientConfig,
  type MagangHubEndpointDefinition,
  type MagangHubEndpointId,
} from '@repo/contracts';

export const DEFAULT_MAGANGHUB_TIMEOUT_MS = 30_000;

export type MagangHubTransportOptions = MagangHubClientConfig & {
  apiBase?: string;
  authBase?: string;
  fetch?: typeof fetch;
};

export interface ResolvedMagangHubConfig {
  monevApiBaseUrl: string;
  kemnakerSsoBaseUrl: string;
  webOrigin: string;
  timeoutMs: number;
  fetchFn: typeof fetch;
}

export interface MonevRequestOptions {
  accessToken: string;
  pathParams?: Record<string, string>;
  query?: Record<string, string | number | undefined>;
  body?: unknown;
}

export function resolveMagangHubConfig(
  options: MagangHubTransportOptions = {}
): ResolvedMagangHubConfig {
  return {
    monevApiBaseUrl: stripTrailingSlash(
      options.monevApiBaseUrl ??
        options.apiBase ??
        MAGANGHUB_DEFAULT_URLS.monevApi
    ),
    kemnakerSsoBaseUrl: stripTrailingSlash(
      options.kemnakerSsoBaseUrl ??
        options.authBase ??
        MAGANGHUB_DEFAULT_URLS.kemnakerSso
    ),
    webOrigin: stripTrailingSlash(
      options.webOrigin ?? MAGANGHUB_DEFAULT_URLS.webOrigin
    ),
    timeoutMs: options.timeoutMs ?? DEFAULT_MAGANGHUB_TIMEOUT_MS,
    fetchFn: options.fetch ?? globalThis.fetch,
  };
}

export async function fetchWithTimeout(
  config: ResolvedMagangHubConfig,
  url: string,
  init: RequestInit,
  endpoint?: MagangHubEndpointId | string
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => {
    controller.abort();
  }, config.timeoutMs);

  try {
    return await config.fetchFn(url, {
      ...init,
      signal: controller.signal,
    });
  } catch (error) {
    if (isAbortError(error, controller.signal)) {
      throw new MagangHubTimeoutError(
        `MagangHub request timed out after ${config.timeoutMs}ms`,
        {
          timeoutMs: config.timeoutMs,
          endpoint,
          cause: error,
        }
      );
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

export async function requestMonev<T>(
  config: ResolvedMagangHubConfig,
  endpoint: MagangHubEndpointDefinition,
  options: MonevRequestOptions
): Promise<T> {
  const url = buildMonevUrl(
    config.monevApiBaseUrl,
    endpoint.path,
    options.pathParams,
    options.query
  );
  const headers = buildMonevHeaders(config.webOrigin, options);
  const response = await executeMonevFetch(
    config,
    url,
    endpoint,
    headers,
    options.body
  );
  const parsed = await readResponsePayload(response);

  if (response.status === 401 || response.status === 403) {
    throw new MagangHubUnauthorizedError(
      `MagangHub unauthorized (${response.status}) on ${endpoint.id}`,
      {
        statusCode: response.status,
        endpoint: endpoint.id,
        responseBody: parsed,
      }
    );
  }

  if (!response.ok) {
    throw new MagangHubApiError(
      `MagangHub request failed (${response.status}) on ${endpoint.id}`,
      {
        statusCode: response.status,
        endpoint: endpoint.id,
        responseBody: parsed,
      }
    );
  }

  return parsed as T;
}

export async function readResponsePayload(
  response: Response
): Promise<unknown> {
  const text = await response.text();
  if (!text) {
    return null;
  }
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return text;
  }
}

async function executeMonevFetch(
  config: ResolvedMagangHubConfig,
  url: string,
  endpoint: MagangHubEndpointDefinition,
  headers: Record<string, string>,
  body: unknown
): Promise<Response> {
  try {
    return await fetchWithTimeout(
      config,
      url,
      {
        method: endpoint.method,
        headers,
        body: body !== undefined ? JSON.stringify(body) : undefined,
      },
      endpoint.id
    );
  } catch (error) {
    if (error instanceof MagangHubApiError) {
      throw error;
    }
    throw new MagangHubApiError(`MagangHub network error on ${endpoint.id}`, {
      endpoint: endpoint.id,
      cause: error,
    });
  }
}

export const DEFAULT_BROWSER_USER_AGENT =
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
export const DEFAULT_ACCEPT_LANGUAGE = 'id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7';

function buildMonevHeaders(
  webOrigin: string,
  options: MonevRequestOptions
): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'Accept-Language': DEFAULT_ACCEPT_LANGUAGE,
    'User-Agent': DEFAULT_BROWSER_USER_AGENT,
    Origin: webOrigin,
    Referer: `${webOrigin}/`,
    Authorization: `Bearer ${options.accessToken}`,
  };
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  return headers;
}

function buildMonevUrl(
  baseUrl: string,
  pathTemplate: string,
  pathParams?: Record<string, string>,
  query?: Record<string, string | number | undefined>
): string {
  let resolvedPath = pathTemplate;
  if (pathParams) {
    for (const [key, value] of Object.entries(pathParams)) {
      resolvedPath = resolvedPath.replace(
        `{${key}}`,
        encodeURIComponent(value)
      );
    }
  }
  const url = new URL(`${baseUrl}${resolvedPath}`);
  if (query) {
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined) {
        url.searchParams.set(key, String(value));
      }
    }
  }
  return url.toString();
}

function stripTrailingSlash(url: string): string {
  return url.replace(/\/+$/, '');
}

function isAbortError(error: unknown, signal: AbortSignal): boolean {
  if (signal.aborted) {
    return true;
  }
  return error instanceof Error && error.name === 'AbortError';
}
