export type DeckListFilters = {
  cursor?: string;
  limit?: number;
  languageCode?: string;
  query?: string;
  isPublic?: boolean;
};

export type DeckCardListFilters = {
  cursor?: string;
  limit?: number;
  facet?: string;
  smartTagId?: string;
  smartTagQuery?: string;
};

export type LexiconSearchFilters = {
  query?: string;
  languageCode?: string;
  cursor?: string;
  limit?: number;
};

export type ReviewStatsRange = '7d' | '30d' | 'all';

/**
 * Centralized TanStack Query key factory.
 * Every query and invalidation must reference this factory to avoid key mismatches.
 */
export const queryKeys = {
  system: {
    all: ['system'] as const,
    capabilities: () => [...queryKeys.system.all, 'capabilities'] as const,
  },
  me: {
    all: ['me'] as const,
    profile: () => [...queryKeys.me.all, 'profile'] as const,
  },
  decks: {
    all: ['decks'] as const,
    lists: () => [...queryKeys.decks.all, 'list'] as const,
    list: (filters: DeckListFilters) => [...queryKeys.decks.lists(), filters] as const,
    details: () => [...queryKeys.decks.all, 'detail'] as const,
    detail: (deckId: string) => [...queryKeys.decks.details(), deckId] as const,
    cards: (deckId: string, filters?: DeckCardListFilters) =>
      [...queryKeys.decks.detail(deckId), 'cards', filters ?? {}] as const,
  },
  smartTags: {
    all: ['smartTags'] as const,
    list: () => [...queryKeys.smartTags.all, 'list'] as const,
  },
  srs: {
    all: ['srs'] as const,
    stats: (asOf?: string) => [...queryKeys.srs.all, 'stats', asOf ?? 'now'] as const,
  },
  loadouts: {
    all: ['loadouts'] as const,
    list: () => [...queryKeys.loadouts.all, 'list'] as const,
    today: () => [...queryKeys.loadouts.all, 'today'] as const,
    detail: (loadoutId: string) => [...queryKeys.loadouts.all, 'detail', loadoutId] as const,
    due: (loadoutId: string) => [...queryKeys.loadouts.all, 'due', loadoutId] as const,
  },
  reviews: {
    all: ['reviews'] as const,
    stats: (range: ReviewStatsRange) => [...queryKeys.reviews.all, 'stats', range] as const,
  },
  notes: {
    all: ['notes'] as const,
    byTarget: (targetId: string) => [...queryKeys.notes.all, 'target', targetId] as const,
  },
  lexicon: {
    all: ['lexicon'] as const,
    search: (filters: LexiconSearchFilters) =>
      [...queryKeys.lexicon.all, 'search', filters] as const,
    sense: (senseId: string) => [...queryKeys.lexicon.all, 'sense', senseId] as const,
  },
  inputMappings: {
    all: ['input-mappings'] as const,
    byLanguage: (langCode: string) => [...queryKeys.inputMappings.all, langCode] as const,
  },
} as const;
