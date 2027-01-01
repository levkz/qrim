import type {
  CreatePatInput,
  CreatePatResponse,
  PatListResponse,
  PersonalAccessToken,
} from '@qrim/shared';
import {
  type QueryObserverResult,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/vue-query';
import { type ComputedRef, type Ref, computed } from 'vue';
import { useApiClient } from '~/lib/api';
import { queryKeys } from '~/queries/keys';
import {
  createTokenMutationOptions,
  fetchTokens,
  revokeTokenMutationOptions,
} from '~/queries/tokens.queries';
import { useSession } from './use-session';

export type UseTokensReturn = {
  tokens: ComputedRef<PersonalAccessToken[]>;
  isPending: Ref<boolean>;
  error: Ref<Error | null>;
  isCreating: Ref<boolean>;
  isRevoking: Ref<boolean>;
  createToken: (input: CreatePatInput) => Promise<CreatePatResponse>;
  revokeToken: (id: string) => Promise<void>;
  refetch: () => Promise<QueryObserverResult<PatListResponse, Error>>;
};

/**
 * Lists, creates, and revokes scoped Personal Access Tokens for the authenticated user.
 */
export function useTokens(): UseTokensReturn {
  const client = useApiClient();
  const queryClient = useQueryClient();
  const { isAuthenticated } = useSession();

  const tokensQuery = useQuery<PatListResponse, Error>({
    queryKey: queryKeys.me.tokens(),
    queryFn: () => fetchTokens(client),
    enabled: isAuthenticated,
  });

  const createMutation = useMutation<CreatePatResponse, Error, CreatePatInput>(
    createTokenMutationOptions(client, queryClient),
  );

  const revokeMutation = useMutation<void, Error, string>(
    revokeTokenMutationOptions(client, queryClient),
  );

  return {
    tokens: computed(() => tokensQuery.data.value?.items ?? []),
    isPending: tokensQuery.isPending,
    error: tokensQuery.error,
    isCreating: createMutation.isPending,
    isRevoking: revokeMutation.isPending,
    createToken: (input) => createMutation.mutateAsync(input),
    revokeToken: (id) => revokeMutation.mutateAsync(id),
    refetch: () => tokensQuery.refetch(),
  };
}
