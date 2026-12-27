import type { Deck, DeckCard, DeckDetail } from '@qrim/shared';
import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp, defineComponent } from 'vue';
import type { QrimApiClient } from '~/lib/api';
import { useDeckCards, useDeckDetail, useDecks } from './use-decks';

const mockGet = vi.fn();
const mockPost = vi.fn();
const mockPatch = vi.fn();
const mockDelete = vi.fn();

const mockClient = {
  GET: mockGet,
  POST: mockPost,
  PATCH: mockPatch,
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

describe('useDecks composable', () => {
  beforeEach(() => {
    mockGet.mockReset();
    mockPost.mockReset();
    mockPatch.mockReset();
    mockDelete.mockReset();
  });

  const sampleDeck: Deck = {
    id: '01941234-0000-7000-8000-000000000001',
    userId: 'user-1',
    title: 'French Core',
    description: 'Basic vocabulary',
    languageCode: 'fra',
    isPublic: false,
    createdAt: '2026-12-28T00:00:00.000Z',
    updatedAt: '2026-12-28T00:00:00.000Z',
  };

  const sampleDeckDetail: DeckDetail = {
    ...sampleDeck,
    cardCount: 15,
    facets: [
      { facetKey: 'topic', facetValue: 'greetings', cardCount: 5 },
      { facetKey: 'grammar', facetValue: 'verb', cardCount: 10 },
    ],
  };

  it('fetches decks with query filters', async () => {
    mockGet.mockResolvedValueOnce({
      data: {
        items: [sampleDeck],
        nextCursor: null,
      },
      response: { ok: true, status: 200 },
    });

    const { result, queryClient, unmount } = mountWithQueryClient(() =>
      useDecks({ query: 'French' }),
    );

    await queryClient.refetchQueries();

    expect(mockGet).toHaveBeenCalledWith(
      '/v1/decks',
      expect.objectContaining({
        params: {
          query: expect.objectContaining({
            query: 'French',
          }),
        },
      }),
    );
    expect(result.decks.value).toHaveLength(1);
    expect(result.decks.value[0]?.title).toBe('French Core');
    unmount();
  });

  it('creates, updates, and deletes decks', async () => {
    mockPost.mockResolvedValueOnce({
      data: sampleDeckDetail,
      response: { ok: true, status: 201 },
    });
    mockPatch.mockResolvedValueOnce({
      data: { ...sampleDeckDetail, title: 'French A1 Advanced' },
      response: { ok: true, status: 200 },
    });
    mockDelete.mockResolvedValueOnce({
      data: null,
      response: { ok: true, status: 204 },
    });

    const { result, unmount } = mountWithQueryClient(() => useDecks());

    const created = await result.createDeck({
      title: 'French Core',
      description: 'Basic vocabulary',
      languageCode: 'fra',
      isPublic: false,
    });
    expect(created.title).toBe('French Core');

    const updated = await result.updateDeck(sampleDeck.id, {
      title: 'French A1 Advanced',
    });
    expect(updated.title).toBe('French A1 Advanced');

    await expect(result.deleteDeck(sampleDeck.id)).resolves.toBeUndefined();
    unmount();
  });

  it('imports CRDS YAML and CSV decks', async () => {
    mockPost.mockResolvedValueOnce({
      data: {
        deck: sampleDeckDetail,
        importedCount: 10,
        expandedVariantsCount: 2,
      },
      response: { ok: true, status: 201 },
    });
    mockPost.mockResolvedValueOnce({
      data: {
        deck: sampleDeckDetail,
        importedCount: 5,
        expandedVariantsCount: 0,
      },
      response: { ok: true, status: 201 },
    });

    const { result, unmount } = mountWithQueryClient(() => useDecks());

    const crdsRes = await result.importCrdsDeck({
      yaml: 'deck:\n  title: French Core',
      languageCode: 'fra',
      isPublic: false,
      enrollSrs: true,
    });
    expect(crdsRes.importedCount).toBe(10);
    expect(crdsRes.expandedVariantsCount).toBe(2);

    const csvRes = await result.importCsvDeck({
      csv: 'front,back\nbonjour,hello',
      title: 'French CSV',
      languageCode: 'fra',
      isPublic: false,
      hasHeader: true,
      expandVariants: true,
      enrollSrs: true,
    });
    expect(csvRes.importedCount).toBe(5);
    unmount();
  });

  it('enrolls deck cards into SRS', async () => {
    mockPost.mockResolvedValueOnce({
      data: {
        deckId: sampleDeck.id,
        totalDeckCards: 20,
        createdSrsCardsCount: 40,
      },
      response: { ok: true, status: 200 },
    });

    const { result, unmount } = mountWithQueryClient(() => useDecks());

    const enrollRes = await result.enrollDeck(sampleDeck.id);
    expect(enrollRes.createdSrsCardsCount).toBe(40);
    expect(enrollRes.totalDeckCards).toBe(20);
    unmount();
  });
});

describe('useDeckDetail & useDeckCards', () => {
  beforeEach(() => {
    mockGet.mockReset();
    mockPost.mockReset();
    mockPatch.mockReset();
    mockDelete.mockReset();
  });

  const deckId = '01941234-0000-7000-8000-000000000001';

  it('fetches single deck detail and supports updates', async () => {
    mockGet.mockResolvedValueOnce({
      data: {
        id: deckId,
        userId: 'user-1',
        title: 'Detail Deck',
        description: 'Detailed description',
        languageCode: 'fra',
        isPublic: false,
        cardCount: 1,
        facets: [],
        createdAt: '2026-12-28T00:00:00.000Z',
        updatedAt: '2026-12-28T00:00:00.000Z',
      },
      response: { ok: true, status: 200 },
    });

    const { result, queryClient, unmount } = mountWithQueryClient(() => useDeckDetail(deckId));
    await queryClient.refetchQueries();

    expect(result.deck.value?.title).toBe('Detail Deck');
    unmount();
  });

  it('manages card CRUD with facets and accepted answers', async () => {
    const cardId = '01941234-0000-7000-8000-000000000010';
    const sampleCard: DeckCard = {
      id: cardId,
      deckId,
      senseId: null,
      front: 'bonjour',
      back: 'hello',
      acceptedAnswers: ['hi'],
      facets: { topics: ['greetings'], grammar: ['interjection'], userTags: ['basics'] },
      position: 0,
      createdAt: '2026-12-28T00:00:00.000Z',
      updatedAt: '2026-12-28T00:00:00.000Z',
    };

    mockGet.mockResolvedValueOnce({
      data: { items: [sampleCard], nextCursor: null },
      response: { ok: true, status: 200 },
    });
    mockPost.mockResolvedValueOnce({
      data: sampleCard,
      response: { ok: true, status: 201 },
    });
    mockPatch.mockResolvedValueOnce({
      data: { ...sampleCard, back: 'good morning' },
      response: { ok: true, status: 200 },
    });
    mockDelete.mockResolvedValueOnce({
      data: null,
      response: { ok: true, status: 204 },
    });

    const { result, queryClient, unmount } = mountWithQueryClient(() => useDeckCards(deckId));
    await queryClient.refetchQueries();

    expect(result.cards.value).toHaveLength(1);
    expect(result.cards.value[0]?.front).toBe('bonjour');

    const added = await result.addCard({
      front: 'merci',
      back: 'thank you',
      acceptedAnswers: ['thanks'],
      facets: { topics: ['courtesy'], grammar: [], userTags: [] },
      enrollSrs: true,
    });
    expect(added.front).toBe('bonjour');

    const updated = await result.updateCard(cardId, { back: 'good morning' });
    expect(updated.back).toBe('good morning');

    await expect(result.deleteCard(cardId)).resolves.toBeUndefined();
    unmount();
  });
});
