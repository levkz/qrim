import type { SmartTag } from '@qrim/shared';
import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp, defineComponent } from 'vue';
import type { QrimApiClient } from '~/lib/api';
import { useSmartTags } from './use-smart-tags';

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

describe('useSmartTags composable', () => {
  beforeEach(() => {
    mockGet.mockReset();
    mockPost.mockReset();
    mockDelete.mockReset();
  });

  const sampleTag: SmartTag = {
    id: '01941234-0000-7000-8000-000000000001',
    userId: 'user-1',
    name: 'Greetings & Basics',
    query: 'topic:greetings AND NOT grammar:slang',
    parsedAst: {
      type: 'and',
      left: { type: 'term', facet: 'topic:greetings' },
      right: { type: 'not', operand: { type: 'term', facet: 'grammar:slang' } },
    },
    createdAt: '2026-12-28T00:00:00.000Z',
    updatedAt: '2026-12-28T00:00:00.000Z',
  };

  it('fetches list of saved smart tags', async () => {
    mockGet.mockResolvedValueOnce({
      data: { items: [sampleTag] },
      response: { ok: true, status: 200 },
    });

    const { result, queryClient, unmount } = mountWithQueryClient(() => useSmartTags());
    await queryClient.refetchQueries();

    expect(result.smartTags.value).toHaveLength(1);
    expect(result.smartTags.value[0]?.name).toBe('Greetings & Basics');
    unmount();
  });

  it('creates and deletes smart tags', async () => {
    mockPost.mockResolvedValueOnce({
      data: sampleTag,
      response: { ok: true, status: 201 },
    });
    mockDelete.mockResolvedValueOnce({
      data: null,
      response: { ok: true, status: 204 },
    });

    const { result, unmount } = mountWithQueryClient(() => useSmartTags());

    const created = await result.createSmartTag({
      name: 'Greetings & Basics',
      query: 'topic:greetings AND NOT grammar:slang',
    });
    expect(created.name).toBe('Greetings & Basics');

    await expect(result.deleteSmartTag(sampleTag.id)).resolves.toBeUndefined();
    unmount();
  });
});
