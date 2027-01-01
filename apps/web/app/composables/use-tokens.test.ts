import type { CreatePatResponse, PersonalAccessToken } from '@qrim/shared';
import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { computed, createApp, defineComponent } from 'vue';
import type { QrimApiClient } from '~/lib/api';
import { queryKeys } from '~/queries/keys';
import { useTokens } from './use-tokens';

const mockGet = vi.fn();
const mockPost = vi.fn();
const mockDelete = vi.fn();

const mockClient = {
  GET: mockGet,
  POST: mockPost,
  DELETE: mockDelete,
} as unknown as QrimApiClient;

vi.mock('~/lib/api', () => ({
  useApiClient: () => mockClient,
}));

vi.mock('./use-session', () => ({
  useSession: () => ({
    isAuthenticated: computed(() => true),
  }),
}));

function mountWithQueryClient<T>(factory: () => T): {
  result: T;
  queryClient: QueryClient;
  unmount: () => void;
} {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
    },
  });
  let result: T | undefined;
  const Root = defineComponent({
    setup() {
      result = factory();
      return () => null;
    },
  });
  const container = document.createElement('div');
  const app = createApp(Root);
  app.use(VueQueryPlugin, { queryClient });
  app.mount(container);

  if (result === undefined) {
    throw new Error('Failed to mount test composable');
  }

  return {
    result,
    queryClient,
    unmount: () => app.unmount(),
  };
}

describe('useTokens composable', () => {
  beforeEach(() => {
    mockGet.mockReset();
    mockPost.mockReset();
    mockDelete.mockReset();
  });

  const sampleToken: PersonalAccessToken = {
    id: '01941234-0000-7000-8000-000000000010',
    name: 'CLI Sync',
    prefix: 'qrim_pat_abc1',
    scopes: ['decks:read', 'srs:write'],
    lastUsedAt: null,
    expiresAt: '2027-04-01T00:00:00.000Z',
    revokedAt: null,
    createdAt: '2027-01-01T00:00:00.000Z',
  };

  it('fetches personal access tokens for the authenticated user', async () => {
    mockGet.mockResolvedValueOnce({
      data: { items: [sampleToken] },
      response: { ok: true, status: 200 },
    });

    const { result, queryClient, unmount } = mountWithQueryClient(() => useTokens());
    await queryClient.refetchQueries({ queryKey: queryKeys.me.tokens() });

    expect(mockGet).toHaveBeenCalledWith('/v1/me/tokens');
    expect(result.tokens.value).toHaveLength(1);
    expect(result.tokens.value[0]?.name).toBe('CLI Sync');
    unmount();
  });

  it('creates a token, invalidates token queries, and revokes a token', async () => {
    const createResponse: CreatePatResponse = {
      token: sampleToken,
      plaintextToken: 'qrim_pat_abc1_secret_value_123',
    };
    mockGet.mockResolvedValue({
      data: { items: [sampleToken] },
      response: { ok: true, status: 200 },
    });
    mockPost.mockResolvedValueOnce({
      data: createResponse,
      response: { ok: true, status: 201 },
    });
    mockDelete.mockResolvedValueOnce({
      data: undefined,
      response: { ok: true, status: 204 },
    });

    const { result, queryClient, unmount } = mountWithQueryClient(() => useTokens());
    const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries');

    const created = await result.createToken({
      name: 'CLI Sync',
      scopes: ['decks:read', 'srs:write'],
      expiresInDays: 90,
    });
    expect(created.plaintextToken).toBe('qrim_pat_abc1_secret_value_123');
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: queryKeys.me.tokens() });

    await expect(result.revokeToken(sampleToken.id)).resolves.toBeUndefined();
    expect(mockDelete).toHaveBeenCalledWith('/v1/me/tokens/{id}', {
      params: { path: { id: sampleToken.id } },
    });
    expect(invalidateSpy).toHaveBeenCalledTimes(2);
    unmount();
  });
});
