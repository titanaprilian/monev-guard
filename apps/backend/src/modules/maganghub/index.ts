import {
  createMagangHubClientInternal,
  type MagangHubBaseClient,
} from './internal/client';
import type { MagangHubTransportOptions } from './internal/http-transport';

export type CreateMagangHubClientOptions = MagangHubTransportOptions;

export type { MagangHubBaseClient };

export function createMagangHubClient(
  options?: CreateMagangHubClientOptions
): MagangHubBaseClient {
  return createMagangHubClientInternal(options);
}
