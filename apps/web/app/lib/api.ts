import { createQrimClient } from '@qrim/client';

export type QrimApiClient = ReturnType<typeof createQrimClient>;

/**
 * Creates a typed `@qrim/client` instance configured with the public API base URL.
 */
export function useApiClient(): QrimApiClient {
  const config = useRuntimeConfig();
  return createQrimClient({
    baseUrl: config.public.apiBaseUrl,
    credentials: 'include',
  });
}
