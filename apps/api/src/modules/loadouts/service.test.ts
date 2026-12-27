import { describe, expect, test } from 'bun:test';
import {
  type CardFacets,
  type SrsCard,
  type SrsCardPreview,
  type StudyCardContent,
  createId,
  parseSmartTagQuery,
} from '@qrim/shared';
import type { Database } from '../../db/client';
import type { OutboxEventInput } from '../../db/outbox';
import { ConflictError, ForbiddenError, ValidationError } from '../../lib/errors';
import type { DecksService } from '../decks';
import type { LexiconService } from '../lexicon';
import type { SrsService } from '../srs';
import type { LoadoutsRepository } from './repository';
import type { LoadoutRow } from './schema';
import { createLoadoutsService } from './service';

function makeFakeDb(outbox: OutboxEventInput[] = []): Database {
  return {
    async transaction<T>(fn: (tx: Database) => Promise<T>): Promise<T> {
      return fn({ outbox } as unknown as Database);
    },
  } as unknown as Database;
}

function makeFakeLoadoutsRepo(): {
  repo: LoadoutsRepository;
  store: Map<string, LoadoutRow>;
} {
  const store = new Map<string, LoadoutRow>();
  let tick = 0;
  const nextDate = () => new Date(Date.UTC(2026, 11, 18, 9, 0, tick++));

  const repo: LoadoutsRepository = {
    async listByUser(_db, userId, options) {
      return Array.from(store.values())
        .filter((row) => !row.deletedAt && row.userId === userId)
        .filter((row) => !options.cursor || row.id > options.cursor)
        .sort((a, b) => {
          if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
          return a.id.localeCompare(b.id);
        })
        .slice(0, options.limit + 1);
    },

    async listAllByUser(_db, userId) {
      return Array.from(store.values())
        .filter((row) => !row.deletedAt && row.userId === userId)
        .sort((a, b) => {
          if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
          return a.id.localeCompare(b.id);
        });
    },

    async findById(_db, id) {
      const row = store.get(id);
      return row && !row.deletedAt ? row : null;
    },

    async findByUserAndSlug(_db, userId, slug) {
      for (const row of store.values()) {
        if (!row.deletedAt && row.userId === userId && row.slug === slug) {
          return row;
        }
      }
      return null;
    },

    async create(_db, row) {
      const now = nextDate();
      const created: LoadoutRow = {
        id: row.id,
        userId: row.userId,
        slug: row.slug ?? null,
        name: row.name,
        description: row.description ?? '',
        isPinned: row.isPinned ?? false,
        isPublic: row.isPublic ?? false,
        sources: row.sources,
        filters: row.filters,
        session: row.session,
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      };
      store.set(created.id, created);
      return created;
    },

    async update(_db, id, patch) {
      const existing = store.get(id);
      if (!existing || existing.deletedAt) return null;
      const updated: LoadoutRow = {
        ...existing,
        slug: patch.slug !== undefined ? patch.slug : existing.slug,
        name: patch.name ?? existing.name,
        description: patch.description ?? existing.description,
        isPinned: patch.isPinned ?? existing.isPinned,
        isPublic: patch.isPublic ?? existing.isPublic,
        sources: patch.sources ?? existing.sources,
        filters: patch.filters ?? existing.filters,
        session: patch.session ?? existing.session,
        updatedAt: nextDate(),
      };
      store.set(id, updated);
      return updated;
    },

    async softDelete(_db, id) {
      const existing = store.get(id);
      if (!existing || existing.deletedAt) return false;
      existing.deletedAt = nextDate();
      return true;
    },
  };

  return { repo, store };
}

function makeSrsCard(overrides: Partial<SrsCard> & { id: string }): SrsCard {
  const now = '2026-12-18T08:00:00.000Z';
  return {
    userId: 'user-1',
    deckId: null,
    targetItemType: 'deck_card',
    targetItemId: createId(),
    targetRevision: null,
    senseId: null,
    lexemeId: null,
    siblingGroupKey: null,
    skillTemplate: 'receptive_recall',
    direction: 'l2_to_l1',
    state: 'new',
    stability: 0,
    difficulty: 0,
    reps: 0,
    lapses: 0,
    scheduledDays: 0,
    learningStep: 0,
    dueAt: now,
    lastReviewAt: null,
    buriedUntil: null,
    suspended: false,
    schedulerId: 'fsrs-6',
    paramsHash: 'fsrs6-default',
    desiredRetention: 0.9,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

function makeStubPreview(asOf = new Date('2026-12-18T09:00:00.000Z')): SrsCardPreview {
  const iso = asOf.toISOString();
  return {
    again: { state: 'learning', scheduledDays: 0, dueAt: iso, stability: 0.4, difficulty: 7 },
    hard: { state: 'learning', scheduledDays: 0, dueAt: iso, stability: 1.2, difficulty: 6 },
    good: { state: 'review', scheduledDays: 1, dueAt: iso, stability: 3.1, difficulty: 5 },
    easy: { state: 'review', scheduledDays: 4, dueAt: iso, stability: 5.8, difficulty: 4 },
  };
}

function makeFakeSrsService(cards: SrsCard[]): SrsService {
  const service: Pick<SrsService, 'listDueCards' | 'previewCard'> = {
    async listDueCards(userId, query) {
      const filtered = cards.filter((c) => {
        if (c.userId !== userId || c.suspended) return false;
        if (!query.includeNew && c.state === 'new') return false;
        return true;
      });
      return { items: filtered.slice(0, query.limit), nextCursor: null };
    },
    async previewCard(_card, asOf) {
      return makeStubPreview(asOf);
    },
  };
  return service as unknown as SrsService;
}

function makeFakeDecksService(
  deckCardsByDeck: Map<
    string,
    Array<{
      id: string;
      senseId: string | null;
      facets: CardFacets;
    }>
  >,
  smartTagsList: Array<{ id: string; name: string; query: string }> = [],
): DecksService {
  const now = '2026-12-18T08:00:00.000Z';
  const service: Pick<
    DecksService,
    'listDecks' | 'listDeckCards' | 'listSmartTags' | 'getDeckCardsContentByIds'
  > = {
    async listDecks(userId) {
      return {
        items: Array.from(deckCardsByDeck.keys()).map((id) => ({
          id,
          userId,
          languageCode: 'fr',
          title: `Deck ${id}`,
          description: '',
          isPublic: false,
          createdAt: now,
          updatedAt: now,
        })),
        nextCursor: null,
      };
    },
    async listDeckCards(_userId, deckId) {
      const items = (deckCardsByDeck.get(deckId) ?? []).map((c, idx) => ({
        id: c.id,
        deckId,
        senseId: c.senseId,
        front: 'front',
        back: 'back',
        acceptedAnswers: [],
        facets: c.facets,
        position: idx,
        createdAt: now,
        updatedAt: now,
      }));
      return { items, nextCursor: null };
    },
    async listSmartTags(userId) {
      return smartTagsList.map((t) => ({
        id: t.id,
        userId,
        name: t.name,
        query: t.query,
        parsedAst: parseSmartTagQuery(t.query),
        createdAt: now,
        updatedAt: now,
      }));
    },
    async getDeckCardsContentByIds(_userId, cardIds) {
      const map = new Map<string, StudyCardContent>();
      const wanted = new Set(cardIds);
      for (const cards of deckCardsByDeck.values()) {
        for (const c of cards) {
          if (wanted.has(c.id)) {
            map.set(c.id, {
              front: `front-${c.id}`,
              back: `back-${c.id}`,
              acceptedAnswers: [`front-${c.id}`],
              languageCode: 'fr',
              facets: c.facets,
            });
          }
        }
      }
      return map;
    },
  };
  return service as unknown as DecksService;
}

describe('LoadoutsService', () => {
  test('provides built-in Today auto-loadout and CRUD with slug uniqueness and ownership', async () => {
    const { repo } = makeFakeLoadoutsRepo();
    const outbox: OutboxEventInput[] = [];
    const service = createLoadoutsService({
      db: makeFakeDb(outbox),
      repo,
      srsService: makeFakeSrsService([]),
      decksService: makeFakeDecksService(new Map()),
      now: () => new Date('2026-12-18T09:00:00.000Z'),
      async writeOutbox(_tx, event) {
        outbox.push(event);
        return createId();
      },
    });

    const today = service.getTodayLoadout('user-1');
    expect(today.id).toBe('today');
    expect(today.isBuiltin).toBe(true);
    expect(today.session.maxNew).toBe(20);
    expect(today.session.maxReviews).toBe(100);

    // Reserved slug 'today' is rejected
    await expect(
      service.createLoadout('user-1', {
        slug: 'today',
        name: 'Conflict',
        description: '',
        isPinned: false,
        isPublic: false,
        sources: { deckIds: [], smartTagIds: [], smartTagQueries: [] },
        filters: { includeFacets: [], excludeTags: [] },
        session: {
          modes: [],
          directions: [],
          interleaveContrasts: false,
          includeNew: true,
          maxNew: 10,
          maxReviews: 50,
          desiredRetention: null,
        },
      }),
    ).rejects.toBeInstanceOf(ConflictError);

    // Invalid smartTagQuery is rejected with ValidationError
    await expect(
      service.createLoadout('user-1', {
        name: 'Bad Query',
        description: '',
        isPinned: false,
        isPublic: false,
        sources: { deckIds: [], smartTagIds: [], smartTagQueries: ['(pos:verb AND'] },
        filters: { includeFacets: [], excludeTags: [] },
        session: {
          modes: [],
          directions: [],
          interleaveContrasts: false,
          includeNew: true,
          maxNew: 10,
          maxReviews: 50,
          desiredRetention: null,
        },
      }),
    ).rejects.toBeInstanceOf(ValidationError);

    const created = await service.createLoadout('user-1', {
      slug: 'french-morning-verbs',
      name: 'Morning French Verbs',
      description: 'Typed verb practice',
      isPinned: true,
      isPublic: false,
      sources: { deckIds: [], smartTagIds: [], smartTagQueries: ['pos:verb AND cefr:A2'] },
      filters: { includeFacets: [], excludeTags: ['user:suspended'] },
      session: {
        modes: ['productive_typed'],
        directions: [],
        interleaveContrasts: true,
        includeNew: true,
        maxNew: 10,
        maxReviews: 40,
        desiredRetention: 0.9,
      },
    });

    expect(created.slug).toBe('french-morning-verbs');
    expect(outbox.map((e) => e.eventType)).toEqual(['loadouts.loadout_created']);

    // Lookup by slug works
    const bySlug = await service.getLoadout('user-1', 'french-morning-verbs');
    expect(bySlug.id).toBe(created.id);

    // Private loadout forbidden for user-2
    await expect(service.getLoadout('user-2', created.id)).rejects.toBeInstanceOf(ForbiddenError);

    // Update & soft delete
    const updated = await service.updateLoadout('user-1', created.id, { isPublic: true });
    expect(updated.isPublic).toBe(true);
    const publicRead = await service.getLoadout('user-2', created.id);
    expect(publicRead.id).toBe(created.id);

    await service.deleteLoadout('user-1', created.id);
    const list = await service.listLoadouts('user-1', { limit: 20 });
    expect(list.items).toHaveLength(0);
  });

  test('assembles due cards filtered by deck, mode, smart tags, facets, limits, and interleaving', async () => {
    const deckA = createId();
    const deckB = createId();
    const card1Id = createId();
    const card2Id = createId();
    const card3Id = createId();
    const card4Id = createId();
    const smartTagId = createId();

    const srsCards: SrsCard[] = [
      makeSrsCard({
        id: createId(),
        deckId: deckA,
        targetItemId: card1Id,
        skillTemplate: 'productive_typed',
        direction: 'l1_to_l2',
        state: 'review',
      }),
      makeSrsCard({
        id: createId(),
        deckId: deckA,
        targetItemId: card2Id,
        skillTemplate: 'receptive_recall',
        direction: 'l2_to_l1',
        state: 'new',
      }),
      makeSrsCard({
        id: createId(),
        deckId: deckB,
        targetItemId: card3Id,
        skillTemplate: 'productive_typed',
        direction: 'l1_to_l2',
        state: 'new',
      }),
      makeSrsCard({
        id: createId(),
        deckId: deckB,
        targetItemId: card4Id,
        skillTemplate: 'productive_typed',
        direction: 'l1_to_l2',
        state: 'review',
      }),
    ];

    const deckCardsByDeck = new Map<
      string,
      Array<{ id: string; senseId: string | null; facets: CardFacets }>
    >([
      [
        deckA,
        [
          {
            id: card1Id,
            senseId: null,
            facets: {
              pos: 'verb',
              cefr: 'A2',
              topics: [],
              grammar: ['grammar:fr/passe-compose'],
              userTags: [],
            },
          },
          {
            id: card2Id,
            senseId: null,
            facets: { pos: 'noun', cefr: 'A1', topics: ['food'], grammar: [], userTags: [] },
          },
        ],
      ],
      [
        deckB,
        [
          {
            id: card3Id,
            senseId: null,
            facets: {
              pos: 'verb',
              cefr: 'A2',
              topics: [],
              grammar: ['grammar:fr/passe-compose'],
              userTags: [],
            },
          },
          {
            id: card4Id,
            senseId: null,
            facets: {
              pos: 'verb',
              cefr: 'A2',
              topics: [],
              grammar: ['grammar:fr/passe-compose'],
              userTags: ['user:difficult'],
            },
          },
        ],
      ],
    ]);

    const { repo } = makeFakeLoadoutsRepo();
    const service = createLoadoutsService({
      db: makeFakeDb(),
      repo,
      srsService: makeFakeSrsService(srsCards),
      decksService: makeFakeDecksService(deckCardsByDeck, [
        { id: smartTagId, name: 'A2 Verbs', query: 'pos:verb AND cefr:A2' },
      ]),
      async writeOutbox() {
        return createId();
      },
    });

    // Built-in Today returns all 4 cards
    const todayDue = await service.getLoadoutDueCards('user-1', 'today', {});
    expect(todayDue.counts.total).toBe(4);
    expect(todayDue.counts.newCount).toBe(2);
    expect(todayDue.counts.reviewCount).toBe(2);

    // Custom loadout filters by mode, smartTagId, includeFacets, excludeTags, and interleaves
    const loadout = await service.createLoadout('user-1', {
      name: 'Passé Composé Verbs',
      description: '',
      isPinned: false,
      isPublic: false,
      sources: {
        deckIds: [deckA, deckB],
        smartTagIds: [smartTagId],
        smartTagQueries: [],
      },
      filters: {
        includeFacets: ['grammar:fr/passe-compose'],
        excludeTags: ['user:difficult'],
      },
      session: {
        modes: ['productive_typed'],
        directions: [],
        interleaveContrasts: true,
        includeNew: true,
        maxNew: 5,
        maxReviews: 10,
        desiredRetention: null,
      },
    });

    const filteredDue = await service.getLoadoutDueCards('user-1', loadout.id, {});
    expect(filteredDue.cards.map((c) => c.targetItemId)).toEqual([card1Id, card3Id]);
    expect(filteredDue.counts).toEqual({ total: 2, newCount: 1, reviewCount: 1 });
    expect(filteredDue.cards[0]?.content).toEqual({
      front: `front-${card1Id}`,
      back: `back-${card1Id}`,
      acceptedAnswers: [`front-${card1Id}`],
      languageCode: 'fr',
      facets: {
        pos: 'verb',
        cefr: 'A2',
        topics: [],
        grammar: ['grammar:fr/passe-compose'],
        userTags: [],
      },
    });
    expect(filteredDue.cards[0]?.preview.good.scheduledDays).toBe(1);
  });

  test('hydrates sense-backed due cards via lexiconService fallback', async () => {
    const senseId = createId();
    const srsCards: SrsCard[] = [
      makeSrsCard({
        id: createId(),
        deckId: null,
        targetItemType: 'sense',
        targetItemId: senseId,
        senseId,
      }),
    ];

    const lexiconService = {
      async getSensesContentByIds(ids: string[]) {
        return new Map(
          ids.map((id) => [
            id,
            {
              front: 'manger',
              back: 'to eat',
              acceptedAnswers: ['manger'],
              languageCode: 'fr',
              facets: { topics: [], grammar: ['cefr:A1'], userTags: [] },
            },
          ]),
        );
      },
    } as unknown as LexiconService;

    const { repo } = makeFakeLoadoutsRepo();
    const service = createLoadoutsService({
      db: makeFakeDb(),
      repo,
      srsService: makeFakeSrsService(srsCards),
      decksService: makeFakeDecksService(new Map()),
      lexiconService,
    });

    const todayDue = await service.getLoadoutDueCards('user-1', 'today', {});
    expect(todayDue.cards).toHaveLength(1);
    expect(todayDue.cards[0]?.content).toEqual({
      front: 'manger',
      back: 'to eat',
      acceptedAnswers: ['manger'],
      languageCode: 'fr',
      facets: { topics: [], grammar: ['cefr:A1'], userTags: [] },
    });
    expect(todayDue.cards[0]?.preview.easy.scheduledDays).toBe(4);
  });
});
