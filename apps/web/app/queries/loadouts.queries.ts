import type {
  CreateLoadoutInput,
  DeckPage,
  Loadout,
  LoadoutPage,
  UpdateLoadoutInput,
} from '@qrim/shared';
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
 * Fetches all saved training loadouts for the authenticated user.
 */
export async function fetchLoadouts(client: QrimApiClient, limit = 50): Promise<LoadoutPage> {
  const result = await client.GET('/v1/loadouts', {
    params: { query: { limit } },
  });
  if (result.data === undefined) {
    throw createApiError('Failed to fetch loadouts', result.response.status, result.error);
  }
  return result.data;
}

/**
 * Fetches the built-in `"Today"` auto-loadout configuration.
 */
export async function fetchTodayLoadout(client: QrimApiClient): Promise<Loadout> {
  const result = await client.GET('/v1/loadouts/today');
  if (result.data === undefined) {
    throw createApiError('Failed to fetch Today loadout', result.response.status, result.error);
  }
  return result.data;
}

/**
 * Fetches a lightweight page of user decks (used to detect `empty_no_decks`).
 */
export async function fetchDecksSummary(client: QrimApiClient, limit = 1): Promise<DeckPage> {
  const result = await client.GET('/v1/decks', {
    params: { query: { limit } },
  });
  if (result.data === undefined) {
    throw createApiError('Failed to fetch decks summary', result.response.status, result.error);
  }
  return result.data;
}

/**
 * Creates a new named loadout preset via `POST /v1/loadouts`.
 */
export async function createLoadout(
  client: QrimApiClient,
  input: CreateLoadoutInput,
): Promise<Loadout> {
  const result = await client.POST('/v1/loadouts', {
    body: input,
  });
  if (result.data === undefined) {
    throw createApiError('Failed to create loadout', result.response.status, result.error);
  }
  return result.data;
}

/**
 * Updates an existing loadout preset via `PATCH /v1/loadouts/{id}`.
 */
export async function updateLoadout(
  client: QrimApiClient,
  id: string,
  input: UpdateLoadoutInput,
): Promise<Loadout> {
  const result = await client.PATCH('/v1/loadouts/{id}', {
    params: { path: { id } },
    body: input,
  });
  if (result.data === undefined) {
    throw createApiError(`Failed to update loadout "${id}"`, result.response.status, result.error);
  }
  return result.data;
}

/**
 * Deletes a saved loadout preset via `DELETE /v1/loadouts/{id}`.
 */
export async function deleteLoadout(client: QrimApiClient, id: string): Promise<void> {
  const result = await client.DELETE('/v1/loadouts/{id}', {
    params: { path: { id } },
  });
  if (!result.response.ok) {
    throw createApiError(`Failed to delete loadout "${id}"`, result.response.status, result.error);
  }
}

export function createLoadoutMutationOptions(
  client: QrimApiClient,
  queryClient: QueryClient,
): MutationOptions<Loadout, Error, CreateLoadoutInput> {
  return {
    mutationFn: (input) => createLoadout(client, input),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.loadouts.all });
    },
  };
}

export function updateLoadoutMutationOptions(
  client: QrimApiClient,
  queryClient: QueryClient,
): MutationOptions<Loadout, Error, { id: string; input: UpdateLoadoutInput }> {
  return {
    mutationFn: ({ id, input }) => updateLoadout(client, id, input),
    onSuccess: async (_data, variables) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.loadouts.list() }),
        queryClient.invalidateQueries({ queryKey: queryKeys.loadouts.detail(variables.id) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.loadouts.due(variables.id) }),
      ]);
    },
  };
}

export function deleteLoadoutMutationOptions(
  client: QrimApiClient,
  queryClient: QueryClient,
): MutationOptions<void, Error, string> {
  return {
    mutationFn: (id) => deleteLoadout(client, id),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.loadouts.all });
    },
  };
}
