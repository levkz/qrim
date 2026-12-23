import type {
  CreateLoadoutInput,
  Loadout,
  LoadoutDueCounts,
  LoadoutDueResponse,
  UpdateLoadoutInput,
} from '@qrim/shared';
import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/vue-query';
import { type ComputedRef, computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { useApiClient } from '~/lib/api';
import { getActiveCardsByLoadout, replaceActiveCardsForLoadout } from '~/lib/offline-db';
import { queryKeys } from '~/queries/keys';
import {
  createLoadoutMutationOptions,
  deleteLoadoutMutationOptions,
  fetchDecksSummary,
  fetchLoadouts,
  fetchTodayLoadout,
  updateLoadoutMutationOptions,
} from '~/queries/loadouts.queries';
import { fetchLoadoutDue } from '~/queries/reviews.queries';

export type LoadoutDueCountsMap = Readonly<Record<string, LoadoutDueCounts>>;

export type UseLoadoutsReturn = {
  todayLoadout: ComputedRef<Loadout | null>;
  todayDueCounts: ComputedRef<LoadoutDueCounts>;
  offlineTodayCount: ComputedRef<number>;
  loadouts: ComputedRef<ReadonlyArray<Loadout>>;
  pinnedLoadouts: ComputedRef<ReadonlyArray<Loadout>>;
  dueCountsById: ComputedRef<LoadoutDueCountsMap>;
  hasAnyDecks: ComputedRef<boolean>;
  isLoading: ComputedRef<boolean>;
  isOnline: ComputedRef<boolean>;
  error: ComputedRef<Error | null>;
  isMutating: ComputedRef<boolean>;
  createLoadout: (input: CreateLoadoutInput) => Promise<Loadout>;
  updateLoadout: (id: string, input: UpdateLoadoutInput) => Promise<Loadout>;
  deleteLoadout: (id: string) => Promise<void>;
  prefetchDue: (loadoutId: string) => Promise<void>;
  refresh: () => Promise<void>;
};

const EMPTY_COUNTS: LoadoutDueCounts = { total: 0, newCount: 0, reviewCount: 0 };

/**
 * Domain composable for `/app` dashboard and `/app/loadouts` preset management.
 * Combines TanStack Query loadout/due state with IndexedDB offline cache awareness.
 */
export function useLoadouts(): UseLoadoutsReturn {
  const client = useApiClient();
  const queryClient = useQueryClient();

  const isOnlineRef = ref(typeof navigator !== 'undefined' ? navigator.onLine : true);
  const offlineTodayCountRef = ref(0);

  async function refreshOfflineCacheCount(): Promise<void> {
    if (typeof indexedDB === 'undefined') {
      return;
    }
    try {
      const cached = await getActiveCardsByLoadout('today');
      offlineTodayCountRef.value = cached.length;
    } catch {
      offlineTodayCountRef.value = 0;
    }
  }

  const updateOnline = (): void => {
    isOnlineRef.value = navigator.onLine;
  };

  onMounted(() => {
    void refreshOfflineCacheCount();
    if (typeof window !== 'undefined') {
      window.addEventListener('online', updateOnline);
      window.addEventListener('offline', updateOnline);
    }
  });

  onBeforeUnmount(() => {
    if (typeof window !== 'undefined') {
      window.removeEventListener('online', updateOnline);
      window.removeEventListener('offline', updateOnline);
    }
  });

  const todayQuery = useQuery({
    queryKey: queryKeys.loadouts.today(),
    queryFn: () => fetchTodayLoadout(client),
  });

  const todayDueQuery = useQuery({
    queryKey: queryKeys.loadouts.due('today'),
    queryFn: async () => {
      const res = await fetchLoadoutDue(client, 'today');
      if (typeof indexedDB !== 'undefined') {
        void replaceActiveCardsForLoadout('today', res.cards, new Date().toISOString()).then(() => {
          offlineTodayCountRef.value = res.cards.length;
        });
      }
      return res;
    },
  });

  const loadoutsQuery = useQuery({
    queryKey: queryKeys.loadouts.list(),
    queryFn: () => fetchLoadouts(client),
  });

  const decksSummaryQuery = useQuery({
    queryKey: queryKeys.decks.list({ limit: 1 }),
    queryFn: () => fetchDecksSummary(client, 1),
  });

  const loadouts = computed<ReadonlyArray<Loadout>>(() => loadoutsQuery.data.value?.items ?? []);
  const pinnedLoadouts = computed<ReadonlyArray<Loadout>>(() =>
    loadouts.value.filter((item) => item.isPinned && !item.isBuiltin),
  );

  const pinnedDueQueries = useQueries({
    queries: computed(() =>
      pinnedLoadouts.value.map((loadout) => ({
        queryKey: queryKeys.loadouts.due(loadout.id),
        queryFn: () => fetchLoadoutDue(client, loadout.id),
      })),
    ),
  });

  const dueCountsById = computed<LoadoutDueCountsMap>(() => {
    const map: Record<string, LoadoutDueCounts> = {};
    const list = pinnedLoadouts.value;
    const results = pinnedDueQueries.value;
    for (let i = 0; i < list.length; i += 1) {
      const loadout = list[i];
      const queryResult = results[i] as { data?: LoadoutDueResponse } | undefined;
      if (loadout && queryResult?.data) {
        map[loadout.id] = queryResult.data.counts;
      }
    }
    return map;
  });

  const createMutation = useMutation(createLoadoutMutationOptions(client, queryClient));
  const updateMutation = useMutation(updateLoadoutMutationOptions(client, queryClient));
  const deleteMutation = useMutation(deleteLoadoutMutationOptions(client, queryClient));

  async function prefetchDue(loadoutId: string): Promise<void> {
    await queryClient.prefetchQuery({
      queryKey: queryKeys.loadouts.due(loadoutId),
      queryFn: async () => {
        const res = await fetchLoadoutDue(client, loadoutId);
        if (typeof indexedDB !== 'undefined') {
          void replaceActiveCardsForLoadout(loadoutId, res.cards, new Date().toISOString());
        }
        return res;
      },
    });
  }

  async function refresh(): Promise<void> {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.loadouts.all }),
      queryClient.invalidateQueries({ queryKey: queryKeys.decks.lists() }),
    ]);
    await refreshOfflineCacheCount();
  }

  const isLoading = computed(
    () =>
      todayQuery.isPending.value ||
      todayDueQuery.isPending.value ||
      loadoutsQuery.isPending.value ||
      decksSummaryQuery.isPending.value,
  );

  const error = computed<Error | null>(
    () =>
      todayQuery.error.value ??
      todayDueQuery.error.value ??
      loadoutsQuery.error.value ??
      decksSummaryQuery.error.value ??
      null,
  );

  const isMutating = computed(
    () =>
      createMutation.isPending.value ||
      updateMutation.isPending.value ||
      deleteMutation.isPending.value,
  );

  return {
    todayLoadout: computed(() => todayQuery.data.value ?? null),
    todayDueCounts: computed(() => todayDueQuery.data.value?.counts ?? EMPTY_COUNTS),
    offlineTodayCount: computed(() => offlineTodayCountRef.value),
    loadouts,
    pinnedLoadouts,
    dueCountsById,
    hasAnyDecks: computed(() => (decksSummaryQuery.data.value?.items.length ?? 0) > 0),
    isLoading,
    isOnline: computed(() => isOnlineRef.value),
    error,
    isMutating,
    createLoadout: (input) => createMutation.mutateAsync(input),
    updateLoadout: (id, input) => updateMutation.mutateAsync({ id, input }),
    deleteLoadout: (id) => deleteMutation.mutateAsync(id),
    prefetchDue,
    refresh,
  };
}
