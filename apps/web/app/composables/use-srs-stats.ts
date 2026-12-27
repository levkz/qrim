import type { SrsStats } from '@qrim/shared';
import { useQuery } from '@tanstack/vue-query';
import { type ComputedRef, type MaybeRefOrGetter, computed, toValue } from 'vue';
import { useApiClient } from '~/lib/api';
import { fetchSrsStats as apiFetchSrsStats } from '~/queries/decks.queries';
import { queryKeys } from '~/queries/keys';

export type UseSrsStatsReturn = {
  stats: ComputedRef<SrsStats | null>;
  isLoading: ComputedRef<boolean>;
  error: ComputedRef<Error | null>;
  refresh: () => Promise<void>;
};

export function useSrsStats(asOf?: MaybeRefOrGetter<string | undefined>): UseSrsStatsReturn {
  const client = useApiClient();
  const resolvedAsOf = computed(() => toValue(asOf));

  const statsQuery = useQuery({
    queryKey: computed(() => queryKeys.srs.stats(resolvedAsOf.value)),
    queryFn: () => apiFetchSrsStats(client, resolvedAsOf.value),
  });

  return {
    stats: computed(() => statsQuery.data.value ?? null),
    isLoading: computed(() => statsQuery.isLoading.value),
    error: computed(() => (statsQuery.error.value as Error | null) ?? null),
    refresh: async () => {
      await statsQuery.refetch();
    },
  };
}
