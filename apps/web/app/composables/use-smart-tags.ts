import type { CreateSmartTagInput, SmartTag } from '@qrim/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query';
import { type ComputedRef, computed } from 'vue';
import { useApiClient } from '~/lib/api';
import {
  createSmartTag as apiCreateSmartTag,
  deleteSmartTag as apiDeleteSmartTag,
  fetchSmartTags as apiFetchSmartTags,
} from '~/queries/decks.queries';
import { queryKeys } from '~/queries/keys';

export type UseSmartTagsReturn = {
  smartTags: ComputedRef<ReadonlyArray<SmartTag>>;
  isLoading: ComputedRef<boolean>;
  error: ComputedRef<Error | null>;
  createSmartTag: (input: CreateSmartTagInput) => Promise<SmartTag>;
  deleteSmartTag: (id: string) => Promise<void>;
  refresh: () => Promise<void>;
};

export function useSmartTags(): UseSmartTagsReturn {
  const client = useApiClient();
  const queryClient = useQueryClient();

  const smartTagsQuery = useQuery({
    queryKey: queryKeys.smartTags.list(),
    queryFn: () => apiFetchSmartTags(client),
  });

  const createMutation = useMutation({
    mutationFn: (input: CreateSmartTagInput) => apiCreateSmartTag(client, input),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.smartTags.list() });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiDeleteSmartTag(client, id),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.smartTags.list() });
    },
  });

  return {
    smartTags: computed(() => smartTagsQuery.data.value ?? []),
    isLoading: computed(() => smartTagsQuery.isLoading.value),
    error: computed(() => (smartTagsQuery.error.value as Error | null) ?? null),
    createSmartTag: (input) => createMutation.mutateAsync(input),
    deleteSmartTag: (id) => deleteMutation.mutateAsync(id),
    refresh: async () => {
      await smartTagsQuery.refetch();
    },
  };
}
