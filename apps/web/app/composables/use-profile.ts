import type { MeResponse, UpdateUserProfile, UserProfile } from '@qrim/shared';
import {
  type QueryObserverResult,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/vue-query';
import { type ComputedRef, type Ref, computed } from 'vue';
import { type QrimApiClient, useApiClient } from '~/lib/api';
import { queryKeys } from '~/queries/keys';
import { useSession } from './use-session';

async function fetchMe(client: QrimApiClient): Promise<MeResponse> {
  const result = await client.GET('/v1/me');
  if (result.data === undefined) {
    throw Object.assign(new Error('Failed to fetch caller profile'), {
      status: result.response.status,
      cause: result.error,
    });
  }
  return result.data;
}

async function patchMyProfile(
  client: QrimApiClient,
  patch: UpdateUserProfile,
): Promise<UserProfile> {
  const result = await client.PATCH('/v1/me/profile', {
    body: patch,
  });
  if (result.data === undefined) {
    throw Object.assign(new Error('Failed to update caller profile'), {
      status: result.response.status,
      cause: result.error,
    });
  }
  return result.data;
}

export type UseProfileReturn = {
  me: ComputedRef<MeResponse | undefined>;
  profile: ComputedRef<UserProfile | undefined>;
  isPending: Ref<boolean>;
  isSaving: Ref<boolean>;
  error: Ref<Error | null>;
  updateProfile: (patch: UpdateUserProfile) => Promise<UserProfile>;
  refetch: () => Promise<QueryObserverResult<MeResponse, Error>>;
};

/**
 * Fetches and updates the authenticated user's study profile via TanStack Query.
 */
export function useProfile(): UseProfileReturn {
  const client = useApiClient();
  const queryClient = useQueryClient();
  const { isAuthenticated } = useSession();

  const meQuery = useQuery<MeResponse, Error>({
    queryKey: queryKeys.me.profile(),
    queryFn: () => fetchMe(client),
    enabled: isAuthenticated,
  });

  const updateMutation = useMutation<UserProfile, Error, UpdateUserProfile>({
    mutationFn: (patch) => patchMyProfile(client, patch),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.me.profile() });
    },
  });

  return {
    me: computed(() => meQuery.data.value),
    profile: computed(() => meQuery.data.value?.profile),
    isPending: meQuery.isPending,
    isSaving: updateMutation.isPending,
    error: meQuery.error,
    updateProfile: (patch) => updateMutation.mutateAsync(patch),
    refetch: () => meQuery.refetch(),
  };
}
