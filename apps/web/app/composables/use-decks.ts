import type {
  CrdsImportRequest,
  CrdsImportResponse,
  CreateDeckCardInput,
  CreateDeckInput,
  CsvImportRequest,
  CsvImportResponse,
  Deck,
  DeckCard,
  DeckDetail,
  EnrollDeckRequest,
  EnrollDeckResponse,
  UpdateDeckCardInput,
  UpdateDeckInput,
} from '@qrim/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query';
import { type ComputedRef, type MaybeRefOrGetter, computed, toValue } from 'vue';
import { useApiClient } from '~/lib/api';
import {
  createDeck as apiCreateDeck,
  createDeckCard as apiCreateDeckCard,
  deleteDeck as apiDeleteDeck,
  deleteDeckCard as apiDeleteDeckCard,
  enrollDeck as apiEnrollDeck,
  fetchDeck as apiFetchDeck,
  fetchDeckCards as apiFetchDeckCards,
  fetchDecks as apiFetchDecks,
  importCrdsDeck as apiImportCrdsDeck,
  importCsvDeck as apiImportCsvDeck,
  updateDeck as apiUpdateDeck,
  updateDeckCard as apiUpdateDeckCard,
} from '~/queries/decks.queries';
import { type DeckCardListFilters, type DeckListFilters, queryKeys } from '~/queries/keys';

export type UseDecksReturn = {
  decks: ComputedRef<ReadonlyArray<Deck>>;
  isLoading: ComputedRef<boolean>;
  error: ComputedRef<Error | null>;
  createDeck: (input: CreateDeckInput) => Promise<DeckDetail>;
  updateDeck: (deckId: string, input: UpdateDeckInput) => Promise<DeckDetail>;
  deleteDeck: (deckId: string) => Promise<void>;
  importCrdsDeck: (input: CrdsImportRequest) => Promise<CrdsImportResponse>;
  importCsvDeck: (input: CsvImportRequest) => Promise<CsvImportResponse>;
  enrollDeck: (deckId: string, input?: EnrollDeckRequest) => Promise<EnrollDeckResponse>;
  refresh: () => Promise<void>;
};

export function useDecks(filters: MaybeRefOrGetter<DeckListFilters> = {}): UseDecksReturn {
  const client = useApiClient();
  const queryClient = useQueryClient();
  const normalizedFilters = computed(() => toValue(filters));

  const decksQuery = useQuery({
    queryKey: computed(() => queryKeys.decks.list(normalizedFilters.value)),
    queryFn: () => apiFetchDecks(client, normalizedFilters.value),
  });

  const createDeckMutation = useMutation({
    mutationFn: (input: CreateDeckInput) => apiCreateDeck(client, input),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.decks.lists() }),
        queryClient.invalidateQueries({ queryKey: queryKeys.loadouts.all }),
      ]);
    },
  });

  const updateDeckMutation = useMutation({
    mutationFn: ({ deckId, input }: { deckId: string; input: UpdateDeckInput }) =>
      apiUpdateDeck(client, deckId, input),
    onSuccess: async (_data, variables) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.decks.lists() }),
        queryClient.invalidateQueries({ queryKey: queryKeys.decks.detail(variables.deckId) }),
      ]);
    },
  });

  const deleteDeckMutation = useMutation({
    mutationFn: (deckId: string) => apiDeleteDeck(client, deckId),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.decks.lists() }),
        queryClient.invalidateQueries({ queryKey: queryKeys.loadouts.all }),
      ]);
    },
  });

  const importCrdsMutation = useMutation({
    mutationFn: (input: CrdsImportRequest) => apiImportCrdsDeck(client, input),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.decks.lists() }),
        queryClient.invalidateQueries({ queryKey: queryKeys.loadouts.all }),
      ]);
    },
  });

  const importCsvMutation = useMutation({
    mutationFn: (input: CsvImportRequest) => apiImportCsvDeck(client, input),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.decks.lists() }),
        queryClient.invalidateQueries({ queryKey: queryKeys.loadouts.all }),
      ]);
    },
  });

  const enrollDeckMutation = useMutation({
    mutationFn: ({ deckId, input }: { deckId: string; input?: EnrollDeckRequest }) =>
      apiEnrollDeck(client, deckId, input),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.srs.all }),
        queryClient.invalidateQueries({ queryKey: queryKeys.loadouts.all }),
      ]);
    },
  });

  return {
    decks: computed(() => decksQuery.data.value?.items ?? []),
    isLoading: computed(() => decksQuery.isLoading.value),
    error: computed(() => (decksQuery.error.value as Error | null) ?? null),
    createDeck: (input) => createDeckMutation.mutateAsync(input),
    updateDeck: (deckId, input) => updateDeckMutation.mutateAsync({ deckId, input }),
    deleteDeck: (deckId) => deleteDeckMutation.mutateAsync(deckId),
    importCrdsDeck: (input) => importCrdsMutation.mutateAsync(input),
    importCsvDeck: (input) => importCsvMutation.mutateAsync(input),
    enrollDeck: (deckId, input) => enrollDeckMutation.mutateAsync({ deckId, input }),
    refresh: async () => {
      await decksQuery.refetch();
    },
  };
}

export type UseDeckDetailReturn = {
  deck: ComputedRef<DeckDetail | null>;
  isLoading: ComputedRef<boolean>;
  error: ComputedRef<Error | null>;
  updateDeck: (input: UpdateDeckInput) => Promise<DeckDetail>;
  enrollDeck: (input?: EnrollDeckRequest) => Promise<EnrollDeckResponse>;
  refresh: () => Promise<void>;
};

export function useDeckDetail(deckId: MaybeRefOrGetter<string>): UseDeckDetailReturn {
  const client = useApiClient();
  const queryClient = useQueryClient();
  const resolvedId = computed(() => toValue(deckId));

  const deckQuery = useQuery({
    queryKey: computed(() => queryKeys.decks.detail(resolvedId.value)),
    queryFn: () => apiFetchDeck(client, resolvedId.value),
    enabled: computed(() => Boolean(resolvedId.value)),
  });

  const updateMutation = useMutation({
    mutationFn: (input: UpdateDeckInput) => apiUpdateDeck(client, resolvedId.value, input),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.decks.detail(resolvedId.value) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.decks.lists() }),
      ]);
    },
  });

  const enrollMutation = useMutation({
    mutationFn: (input?: EnrollDeckRequest) => apiEnrollDeck(client, resolvedId.value, input),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.srs.all }),
        queryClient.invalidateQueries({ queryKey: queryKeys.loadouts.all }),
      ]);
    },
  });

  return {
    deck: computed(() => deckQuery.data.value ?? null),
    isLoading: computed(() => deckQuery.isLoading.value),
    error: computed(() => (deckQuery.error.value as Error | null) ?? null),
    updateDeck: (input) => updateMutation.mutateAsync(input),
    enrollDeck: (input) => enrollMutation.mutateAsync(input),
    refresh: async () => {
      await deckQuery.refetch();
    },
  };
}

export type UseDeckCardsReturn = {
  cards: ComputedRef<ReadonlyArray<DeckCard>>;
  isLoading: ComputedRef<boolean>;
  error: ComputedRef<Error | null>;
  addCard: (input: CreateDeckCardInput) => Promise<DeckCard>;
  updateCard: (cardId: string, input: UpdateDeckCardInput) => Promise<DeckCard>;
  deleteCard: (cardId: string) => Promise<void>;
  refresh: () => Promise<void>;
};

export function useDeckCards(
  deckId: MaybeRefOrGetter<string>,
  filters: MaybeRefOrGetter<DeckCardListFilters> = {},
): UseDeckCardsReturn {
  const client = useApiClient();
  const queryClient = useQueryClient();
  const resolvedId = computed(() => toValue(deckId));
  const resolvedFilters = computed(() => toValue(filters));

  const cardsQuery = useQuery({
    queryKey: computed(() => queryKeys.decks.cards(resolvedId.value, resolvedFilters.value)),
    queryFn: () => apiFetchDeckCards(client, resolvedId.value, resolvedFilters.value),
    enabled: computed(() => Boolean(resolvedId.value)),
  });

  const addCardMutation = useMutation({
    mutationFn: (input: CreateDeckCardInput) => apiCreateDeckCard(client, resolvedId.value, input),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.decks.detail(resolvedId.value) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.decks.cards(resolvedId.value) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.loadouts.all }),
      ]);
    },
  });

  const updateCardMutation = useMutation({
    mutationFn: ({ cardId, input }: { cardId: string; input: UpdateDeckCardInput }) =>
      apiUpdateDeckCard(client, resolvedId.value, cardId, input),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.decks.detail(resolvedId.value) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.decks.cards(resolvedId.value) }),
      ]);
    },
  });

  const deleteCardMutation = useMutation({
    mutationFn: (cardId: string) => apiDeleteDeckCard(client, resolvedId.value, cardId),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.decks.detail(resolvedId.value) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.decks.cards(resolvedId.value) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.loadouts.all }),
      ]);
    },
  });

  return {
    cards: computed(() => cardsQuery.data.value?.items ?? []),
    isLoading: computed(() => cardsQuery.isLoading.value),
    error: computed(() => (cardsQuery.error.value as Error | null) ?? null),
    addCard: (input) => addCardMutation.mutateAsync(input),
    updateCard: (cardId, input) => updateCardMutation.mutateAsync({ cardId, input }),
    deleteCard: (cardId) => deleteCardMutation.mutateAsync(cardId),
    refresh: async () => {
      await cardsQuery.refetch();
    },
  };
}
