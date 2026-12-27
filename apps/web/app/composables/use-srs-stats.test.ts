import type { SrsStats } from '@qrim/shared';
import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp, defineComponent } from 'vue';
import type { QrimApiClient } from '~/lib/api';
import { useSrsStats } from './use-srs-stats';

const mockGet = vi.fn();

const mockClient = {
  GET: mockGet,
} as unknown as QrimApiClient;

vi.mock('~/lib/api', () => ({
  useApiClient: () => mockClient,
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

describe('useSrsStats composable', () => {
  beforeEach(() => {
    mockGet.mockReset();
  });

  const sampleStats: SrsStats = {
    totalCards: 120,
    dueCards: 14,
    buriedCards: 2,
    suspendedCards: 0,
    cardsByState: {
      new: 20,
      learning: 10,
      review: 85,
      relearning: 5,
    },
    totalReviews: 350,
    scheduledReviews: 106,
    optimizationReady: false,
    optimizationThreshold: 1000,
  };

  it('fetches SRS stats and provides reactive properties', async () => {
    mockGet.mockResolvedValueOnce({
      data: sampleStats,
      response: { ok: true, status: 200 },
    });

    const { result, queryClient, unmount } = mountWithQueryClient(() => useSrsStats());
    await queryClient.refetchQueries();

    expect(result.stats.value?.totalCards).toBe(120);
    expect(result.stats.value?.dueCards).toBe(14);
    expect(result.stats.value?.cardsByState.review).toBe(85);
    expect(result.stats.value?.optimizationReady).toBe(false);
    unmount();
  });
});
