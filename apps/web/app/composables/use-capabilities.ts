import { type QueryObserverResult, useQuery } from '@tanstack/vue-query';
import { type ComputedRef, type Ref, computed } from 'vue';
import { type QrimApiClient, useApiClient } from '~/lib/api';
import { queryKeys } from '~/queries/keys';

async function fetchCapabilities(client: QrimApiClient) {
  const result = await client.GET('/v1/capabilities');
  if (result.data === undefined) {
    throw Object.assign(new Error('Failed to fetch API capabilities'), {
      status: result.response.status,
      cause: result.error,
    });
  }
  return result.data;
}

export type CapabilitiesData = Awaited<ReturnType<typeof fetchCapabilities>>;

export type UseCapabilitiesReturn = {
  capabilities: ComputedRef<CapabilitiesData | undefined>;
  isPending: Ref<boolean>;
  isError: Ref<boolean>;
  error: Ref<Error | null>;
  refetch: () => Promise<QueryObserverResult<CapabilitiesData, Error>>;
};

/**
 * Fetches server capabilities from `/v1/capabilities` through TanStack Query.
 */
export function useCapabilities(): UseCapabilitiesReturn {
  const client = useApiClient();

  const query = useQuery<CapabilitiesData, Error>({
    queryKey: queryKeys.system.capabilities(),
    queryFn: () => fetchCapabilities(client),
    staleTime: 15 * 60_000,
  });

  return {
    capabilities: computed(() => query.data.value),
    isPending: query.isPending,
    isError: query.isError,
    error: query.error,
    refetch: () => query.refetch(),
  };
}
