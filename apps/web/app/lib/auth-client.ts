import { createAuthClient } from 'better-auth/vue';

export type QrimAuthClient = ReturnType<typeof createAuthClient>;

/**
 * Creates a Better Auth Vue client configured for the Qrim API server.
 */
export function useAuthClient(): QrimAuthClient {
  const config = useRuntimeConfig();
  return createAuthClient({
    baseURL: config.public.apiBaseUrl,
    fetchOptions: {
      credentials: 'include',
    },
  });
}
