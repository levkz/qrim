import type { CreatePatInput, CreatePatResponse, PatListResponse } from '@qrim/shared';
import type { MutationOptions, QueryClient } from '@tanstack/vue-query';
import type { QrimApiClient } from '~/lib/api';
import { queryKeys } from './keys';

function createApiError(
  message: string,
  status: number,
  cause: unknown,
): Error & { status: number } {
  return Object.assign(new Error(message), { status, cause });
}

/**
 * Fetches metadata for all Personal Access Tokens belonging to the authenticated user.
 */
export async function fetchTokens(client: QrimApiClient): Promise<PatListResponse> {
  const result = await client.GET('/v1/me/tokens');
  if (result.data === undefined) {
    throw createApiError(
      'Failed to fetch personal access tokens',
      result.response.status,
      result.error,
    );
  }
  return result.data;
}

/**
 * Creates a scoped Personal Access Token via `POST /v1/me/tokens`.
 * The returned `plaintextToken` is only available in this response.
 */
export async function createToken(
  client: QrimApiClient,
  input: CreatePatInput,
): Promise<CreatePatResponse> {
  const result = await client.POST('/v1/me/tokens', {
    body: input,
  });
  if (result.data === undefined) {
    throw createApiError(
      'Failed to create personal access token',
      result.response.status,
      result.error,
    );
  }
  return result.data;
}

/**
 * Revokes a Personal Access Token via `DELETE /v1/me/tokens/{id}`.
 */
export async function revokeToken(client: QrimApiClient, id: string): Promise<void> {
  const result = await client.DELETE('/v1/me/tokens/{id}', {
    params: { path: { id } },
  });
  if (!result.response.ok) {
    throw createApiError(
      'Failed to revoke personal access token',
      result.response.status,
      result.error,
    );
  }
}

export function createTokenMutationOptions(
  client: QrimApiClient,
  queryClient: QueryClient,
): MutationOptions<CreatePatResponse, Error, CreatePatInput> {
  return {
    mutationFn: (input) => createToken(client, input),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.me.tokens() });
    },
  };
}

export function revokeTokenMutationOptions(
  client: QrimApiClient,
  queryClient: QueryClient,
): MutationOptions<void, Error, string> {
  return {
    mutationFn: (id) => revokeToken(client, id),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.me.tokens() });
    },
  };
}
