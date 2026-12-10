import type {
  MagangHubCredentials,
  MagangHubEndpointDefinition,
  MagangHubSession,
} from '@repo/contracts';
import {
  requestMonev,
  resolveMagangHubConfig,
  type MagangHubTransportOptions,
  type MonevRequestOptions,
} from './http-transport';
import { executeKemnakerSso, type SsoCredentialsInput } from './sso';

export interface MagangHubBaseClient {
  loginWithSso(credentials: SsoCredentialsInput): Promise<MagangHubSession>;
  login(credentials: MagangHubCredentials): Promise<MagangHubSession>;
  request<T>(
    endpoint: MagangHubEndpointDefinition,
    options: MonevRequestOptions
  ): Promise<T>;
}

export function createMagangHubClientInternal(
  options: MagangHubTransportOptions = {}
): MagangHubBaseClient {
  const config = resolveMagangHubConfig(options);

  const loginWithSso = (
    credentials: SsoCredentialsInput
  ): Promise<MagangHubSession> => executeKemnakerSso(config, credentials);

  return {
    loginWithSso,
    login: (credentials: MagangHubCredentials) =>
      loginWithSso({
        username: credentials.email,
        password: credentials.password,
      }),
    request: <T>(
      endpoint: MagangHubEndpointDefinition,
      requestOptions: MonevRequestOptions
    ): Promise<T> => requestMonev<T>(config, endpoint, requestOptions),
  };
}
