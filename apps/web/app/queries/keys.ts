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

export type CourseListFilters = {
  targetLanguage?: string;
  cursor?: string;
  limit?: number;
};

export type AnnotationListFilters = {
  targetType?: 'lesson' | 'theory' | 'sense' | 'card';
  targetId?: string;
  kind?: 'bookmark' | 'highlight' | 'note';
  cursor?: string;
  limit?: number;
};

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
    tokens: () => [...queryKeys.me.all, 'tokens'] as const,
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
  courses: {
    all: ['courses'] as const,
    lists: () => [...queryKeys.courses.all, 'list'] as const,
    list: (filters: CourseListFilters) => [...queryKeys.courses.lists(), filters] as const,
    trees: () => [...queryKeys.courses.all, 'tree'] as const,
    tree: (slugOrId: string) => [...queryKeys.courses.trees(), slugOrId] as const,
    lesson: (slugOrId: string, lessonSlug: string) =>
      [...queryKeys.courses.all, 'lesson', slugOrId, lessonSlug] as const,
    theory: (slugOrId: string, theorySlug: string) =>
      [...queryKeys.courses.all, 'theory', slugOrId, theorySlug] as const,
    competence: (slugOrId: string) => [...queryKeys.courses.all, 'competence', slugOrId] as const,
    chapters: (courseId: string) => [...queryKeys.courses.all, 'chapters', courseId] as const,
  },
  annotations: {
    all: ['annotations'] as const,
    lists: () => [...queryKeys.annotations.all, 'list'] as const,
    list: (filters: AnnotationListFilters) => [...queryKeys.annotations.lists(), filters] as const,
    backlinks: (targetType: 'lesson' | 'theory' | 'sense' | 'card', targetId: string) =>
      [...queryKeys.annotations.all, 'backlinks', targetType, targetId] as const,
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
