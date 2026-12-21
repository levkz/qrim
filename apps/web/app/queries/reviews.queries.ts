import type { LoadoutDueResponse, ReviewBatchResponse, SubmitReviewBatchInput } from '@qrim/shared';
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
 * Fetches hydrated due SRS cards for a loadout (including `id = "today"`).
 */
export async function fetchLoadoutDue(
  client: QrimApiClient,
  loadoutId: string,
  asOf?: string,
): Promise<LoadoutDueResponse> {
  const result = await client.GET('/v1/loadouts/{id}/due', {
    params: {
      path: { id: loadoutId },
      ...(asOf !== undefined ? { query: { asOf } } : {}),
    },
  });
  if (result.data === undefined) {
    throw createApiError(
      `Failed to fetch due cards for loadout "${loadoutId}"`,
      result.response.status,
      result.error,
    );
  }
  return result.data;
}

/**
 * Submits a batch of queued or live reviews idempotently to `POST /v1/reviews/batch`.
 */
export async function postReviewBatch(
  client: QrimApiClient,
  input: SubmitReviewBatchInput,
): Promise<ReviewBatchResponse> {
  const result = await client.POST('/v1/reviews/batch', {
    body: input,
  });
  if (result.data === undefined) {
    throw createApiError('Failed to submit review batch', result.response.status, result.error);
  }
  return result.data;
}

/**
 * Invalidates all server queries affected after a confirmed review batch sync.
 */
export async function invalidateAfterReviewBatch(queryClient: QueryClient): Promise<void> {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: queryKeys.loadouts.all }),
    queryClient.invalidateQueries({ queryKey: queryKeys.reviews.all }),
    queryClient.invalidateQueries({ queryKey: queryKeys.decks.lists() }),
  ]);
}

/**
 * Shared TanStack Query mutation options for submitting a review batch.
 */
export function submitReviewBatchMutationOptions(
  client: QrimApiClient,
  queryClient: QueryClient,
): MutationOptions<ReviewBatchResponse, Error, SubmitReviewBatchInput> {
  return {
    mutationFn: (input) => postReviewBatch(client, input),
    onSuccess: async () => {
      await invalidateAfterReviewBatch(queryClient);
    },
  };
}
