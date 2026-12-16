import createClient from 'openapi-fetch';
import type { paths } from './schema';

export type { components, paths } from './schema';

/** Configuration options for creating a typed Qrim API client. */
export interface QrimClientOptions {
  baseUrl: string;
  headers?: Record<string, string>;
  credentials?: RequestCredentials;
}

/** Create a typed OpenAPI client for the Qrim REST API. */
export function createQrimClient(
  options: QrimClientOptions,
): ReturnType<typeof createClient<paths>> {
  return createClient<paths>({
    baseUrl: options.baseUrl,
    ...(options.headers !== undefined ? { headers: options.headers } : {}),
    ...(options.credentials !== undefined ? { credentials: options.credentials } : {}),
  });
}
