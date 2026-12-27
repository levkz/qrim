import {
  type CardFacets,
  type CreateLoadoutInput,
  type DeckCard,
  type Loadout,
  type LoadoutDueCard,
  type LoadoutDueQuery,
  type LoadoutDueResponse,
  type LoadoutPage,
  type SmartTagAst,
  type SrsCard,
  type StudyCardContent,
  type UpdateLoadoutInput,
  createId,
  matchesSmartTag,
  normalizeNfc,
  parseSmartTagQuery,
} from '@qrim/shared';
import type { Database, Transaction } from '../../db/client';
import { type OutboxEventInput, writeOutboxEvent } from '../../db/outbox';
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from '../../lib/errors';
import type { DecksService } from '../decks';
import type { LexiconService } from '../lexicon';
import type { SrsService } from '../srs';
import type { LoadoutsRepository } from './repository';
import type { LoadoutRow } from './schema';

type Db = Database | Transaction;

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_DUE_FETCH = 1000;

export interface LoadoutsService {
  getTodayLoadout(userId: string): Loadout;
  listLoadouts(userId: string, options: { cursor?: string; limit: number }): Promise<LoadoutPage>;
  getLoadout(userId: string, idOrSlug: string): Promise<Loadout>;
  createLoadout(userId: string, input: CreateLoadoutInput): Promise<Loadout>;
  updateLoadout(userId: string, id: string, input: UpdateLoadoutInput): Promise<Loadout>;
  deleteLoadout(userId: string, id: string): Promise<void>;
  getUserLoadoutsForExport(userId: string): Promise<Loadout[]>;
  getLoadoutDueCards(
    userId: string,
    idOrToday: string,
    query: LoadoutDueQuery,
  ): Promise<LoadoutDueResponse>;
}

export type CreateLoadoutsServiceDeps = {
  db: Database;
  repo: LoadoutsRepository;
  srsService: SrsService;
  decksService: DecksService;
  lexiconService?: LexiconService;
  writeOutbox?: (tx: Db, event: OutboxEventInput) => Promise<string>;
  now?: () => Date;
};

function toLoadout(row: LoadoutRow): Loadout {
  return {
    id: row.id,
    userId: row.userId,
    slug: row.slug,
    name: row.name,
    description: row.description,
    isBuiltin: false,
    isPinned: row.isPinned,
    isPublic: row.isPublic,
    sources: row.sources,
    filters: row.filters,
    session: row.session,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function buildTodayLoadout(userId: string, now: Date): Loadout {
  const iso = now.toISOString();
  return {
    id: 'today',
    userId,
    slug: 'today',
    name: 'Today',
    description:
      'Built-in auto-loadout aggregating all due cards across your active decks and courses.',
    isBuiltin: true,
    isPinned: true,
    isPublic: false,
    sources: {
      deckIds: [],
      smartTagIds: [],
      smartTagQueries: [],
    },
    filters: {
      includeFacets: [],
      excludeTags: ['user:suspended'],
    },
    session: {
      modes: [],
      directions: [],
      interleaveContrasts: false,
      includeNew: true,
      maxNew: 20,
      maxReviews: 100,
      desiredRetention: null,
    },
    createdAt: iso,
    updatedAt: iso,
  };
}

function compileFacetQueries(queries: string[], fieldName: string): SmartTagAst[] {
  const compiled: SmartTagAst[] = [];
  for (const query of queries) {
    try {
      compiled.push(parseSmartTagQuery(query));
    } catch (error) {
      throw new ValidationError(
        `Invalid ${fieldName} expression "${query}": ${error instanceof Error ? error.message : 'parse error'}`,
      );
    }
  }
  return compiled;
}

function interleaveByGroup(cards: SrsCard[]): SrsCard[] {
  const buckets = new Map<string, SrsCard[]>();
  for (const card of cards) {
    const key = `${card.deckId ?? 'none'}:${card.skillTemplate}:${card.direction}`;
    const bucket = buckets.get(key);
    if (bucket) {
      bucket.push(card);
    } else {
      buckets.set(key, [card]);
    }
  }

  const queues = Array.from(buckets.values());
  const result: SrsCard[] = [];
  let index = 0;
  let added = true;

  while (added) {
    added = false;
    for (const queue of queues) {
      const card = queue[index];
      if (card) {
        result.push(card);
        added = true;
      }
    }
    index++;
  }

  return result;
}

async function fetchAllDueCards(
  srsService: SrsService,
  userId: string,
  includeNew: boolean,
  asOf?: string,
): Promise<SrsCard[]> {
  const collected: SrsCard[] = [];
  let cursor: string | undefined;

  while (collected.length < MAX_DUE_FETCH) {
    const page = await srsService.listDueCards(userId, {
      includeNew,
      limit: 100,
      ...(asOf !== undefined ? { asOf } : {}),
      ...(cursor !== undefined ? { cursor } : {}),
    });
    collected.push(...page.items);
    if (!page.nextCursor || page.items.length === 0) {
      break;
    }
    cursor = page.nextCursor;
  }

  return collected;
}

async function buildDeckCardFacetIndex(
  decksService: DecksService,
  userId: string,
  deckIds: string[],
): Promise<Map<string, CardFacets>> {
  const targetDeckIds = new Set<string>(deckIds);

  if (targetDeckIds.size === 0) {
    let cursor: string | undefined;
    while (true) {
      const page = await decksService.listDecks(userId, {
        limit: 100,
        ...(cursor !== undefined ? { cursor } : {}),
      });
      for (const deck of page.items) {
        targetDeckIds.add(deck.id);
      }
      if (!page.nextCursor || page.items.length === 0) {
        break;
      }
      cursor = page.nextCursor;
    }
  }

  const facetByItemId = new Map<string, CardFacets>();
  for (const deckId of targetDeckIds) {
    let cursor: string | undefined;
    while (true) {
      let cardsPage: { items: DeckCard[]; nextCursor: string | null };
      try {
        cardsPage = await decksService.listDeckCards(userId, deckId, {
          limit: 100,
          ...(cursor !== undefined ? { cursor } : {}),
        });
      } catch (error) {
        if (error instanceof NotFoundError || error instanceof ForbiddenError) {
          break;
        }
        throw error;
      }

      for (const card of cardsPage.items) {
        facetByItemId.set(card.id, card.facets);
        if (card.senseId) {
          facetByItemId.set(card.senseId, card.facets);
        }
      }

      if (!cardsPage.nextCursor || cardsPage.items.length === 0) {
        break;
      }
      cursor = cardsPage.nextCursor;
    }
  }

  return facetByItemId;
}

/**
 * Loadouts domain service: manages saved study presets, built-in "Today" auto-loadout,
 * and due-card queue assembly across decks, smart tags, facets, and SRS modes.
 */
export function createLoadoutsService(deps: CreateLoadoutsServiceDeps): LoadoutsService {
  const emitOutbox = deps.writeOutbox ?? writeOutboxEvent;
  const nowFn = deps.now ?? (() => new Date());

  return {
    getTodayLoadout(userId) {
      return buildTodayLoadout(userId, nowFn());
    },

    async listLoadouts(userId, options) {
      const rows = await deps.repo.listByUser(deps.db, userId, options);
      const hasMore = rows.length > options.limit;
      const pageRows = hasMore ? rows.slice(0, options.limit) : rows;
      const last = pageRows[pageRows.length - 1];
      return {
        items: pageRows.map(toLoadout),
        nextCursor: hasMore && last ? last.id : null,
      };
    },

    async getLoadout(userId, idOrSlug) {
      if (idOrSlug === 'today') {
        return buildTodayLoadout(userId, nowFn());
      }

      const row = UUID_REGEX.test(idOrSlug)
        ? await deps.repo.findById(deps.db, idOrSlug)
        : await deps.repo.findByUserAndSlug(deps.db, userId, idOrSlug);

      if (!row) {
        throw new NotFoundError('Loadout', idOrSlug);
      }
      if (row.userId !== userId && !row.isPublic) {
        throw new ForbiddenError('You do not have access to this loadout');
      }
      return toLoadout(row);
    },

    async createLoadout(userId, input) {
      compileFacetQueries(input.sources.smartTagQueries, 'smartTagQueries');
      compileFacetQueries(input.filters.includeFacets, 'includeFacets');
      compileFacetQueries(input.filters.excludeTags, 'excludeTags');

      const slug = input.slug ? normalizeNfc(input.slug) : null;
      if (slug) {
        if (slug === 'today') {
          throw new ConflictError('Slug "today" is reserved for the built-in Today loadout');
        }
        const existing = await deps.repo.findByUserAndSlug(deps.db, userId, slug);
        if (existing) {
          throw new ConflictError(`Loadout slug "${slug}" already exists`);
        }
      }

      const id = createId();
      return deps.db.transaction(async (tx) => {
        const created = await deps.repo.create(tx, {
          id,
          userId,
          slug,
          name: normalizeNfc(input.name),
          description: normalizeNfc(input.description),
          isPinned: input.isPinned,
          isPublic: input.isPublic,
          sources: input.sources,
          filters: input.filters,
          session: input.session,
        });

        await emitOutbox(tx, {
          eventType: 'loadouts.loadout_created',
          aggregateId: created.id,
          payload: {
            loadoutId: created.id,
            userId,
            name: created.name,
            slug: created.slug,
          },
        });

        return toLoadout(created);
      });
    },

    async updateLoadout(userId, id, input) {
      const existing = await deps.repo.findById(deps.db, id);
      if (!existing) {
        throw new NotFoundError('Loadout', id);
      }
      if (existing.userId !== userId) {
        throw new ForbiddenError('You do not own this loadout');
      }

      if (input.sources) {
        compileFacetQueries(input.sources.smartTagQueries, 'smartTagQueries');
      }
      if (input.filters) {
        compileFacetQueries(input.filters.includeFacets, 'includeFacets');
        compileFacetQueries(input.filters.excludeTags, 'excludeTags');
      }

      let nextSlug: string | null | undefined;
      if (input.slug !== undefined) {
        nextSlug = input.slug ? normalizeNfc(input.slug) : null;
        if (nextSlug === 'today') {
          throw new ConflictError('Slug "today" is reserved for the built-in Today loadout');
        }
        if (nextSlug && nextSlug !== existing.slug) {
          const conflicting = await deps.repo.findByUserAndSlug(deps.db, userId, nextSlug);
          if (conflicting) {
            throw new ConflictError(`Loadout slug "${nextSlug}" already exists`);
          }
        }
      }

      return deps.db.transaction(async (tx) => {
        const updated = await deps.repo.update(tx, id, {
          ...(nextSlug !== undefined ? { slug: nextSlug } : {}),
          ...(input.name !== undefined ? { name: normalizeNfc(input.name) } : {}),
          ...(input.description !== undefined
            ? { description: normalizeNfc(input.description) }
            : {}),
          ...(input.isPinned !== undefined ? { isPinned: input.isPinned } : {}),
          ...(input.isPublic !== undefined ? { isPublic: input.isPublic } : {}),
          ...(input.sources !== undefined ? { sources: input.sources } : {}),
          ...(input.filters !== undefined ? { filters: input.filters } : {}),
          ...(input.session !== undefined ? { session: input.session } : {}),
        });
        if (!updated) {
          throw new NotFoundError('Loadout', id);
        }

        await emitOutbox(tx, {
          eventType: 'loadouts.loadout_updated',
          aggregateId: updated.id,
          payload: {
            loadoutId: updated.id,
            userId,
            name: updated.name,
          },
        });

        return toLoadout(updated);
      });
    },

    async deleteLoadout(userId, id) {
      const existing = await deps.repo.findById(deps.db, id);
      if (!existing) {
        throw new NotFoundError('Loadout', id);
      }
      if (existing.userId !== userId) {
        throw new ForbiddenError('You do not own this loadout');
      }

      await deps.db.transaction(async (tx) => {
        const deleted = await deps.repo.softDelete(tx, id);
        if (!deleted) {
          throw new NotFoundError('Loadout', id);
        }
        await emitOutbox(tx, {
          eventType: 'loadouts.loadout_deleted',
          aggregateId: id,
          payload: { loadoutId: id, userId },
        });
      });
    },

    async getUserLoadoutsForExport(userId) {
      const rows = await deps.repo.listAllByUser(deps.db, userId);
      return rows.map(toLoadout);
    },

    async getLoadoutDueCards(userId, idOrToday, query) {
      const loadout =
        idOrToday === 'today'
          ? buildTodayLoadout(userId, nowFn())
          : await this.getLoadout(userId, idOrToday);

      const dueCards = await fetchAllDueCards(
        deps.srsService,
        userId,
        loadout.session.includeNew,
        query.asOf,
      );

      const deckIdSet = new Set(loadout.sources.deckIds);
      const modeSet = new Set(loadout.session.modes);
      const directionSet = new Set(loadout.session.directions);

      let filtered = dueCards.filter((card) => {
        if (deckIdSet.size > 0 && (!card.deckId || !deckIdSet.has(card.deckId))) {
          return false;
        }
        if (modeSet.size > 0 && !modeSet.has(card.skillTemplate)) {
          return false;
        }
        if (directionSet.size > 0 && !directionSet.has(card.direction)) {
          return false;
        }
        return true;
      });

      const effectiveExcludeTags = loadout.filters.excludeTags.filter(
        (tag) => tag !== 'user:suspended',
      );
      const hasSmartTagFilter =
        loadout.sources.smartTagIds.length > 0 ||
        loadout.sources.smartTagQueries.length > 0 ||
        loadout.filters.includeFacets.length > 0 ||
        effectiveExcludeTags.length > 0;

      if (hasSmartTagFilter && filtered.length > 0) {
        const smartTagAsts: SmartTagAst[] = compileFacetQueries(
          loadout.sources.smartTagQueries,
          'smartTagQueries',
        );

        if (loadout.sources.smartTagIds.length > 0) {
          const userSmartTags = await deps.decksService.listSmartTags(userId);
          const tagById = new Map(userSmartTags.map((tag) => [tag.id, tag]));
          for (const tagId of loadout.sources.smartTagIds) {
            const tag = tagById.get(tagId);
            if (tag) {
              smartTagAsts.push(tag.parsedAst);
            }
          }
        }

        const includeAsts = compileFacetQueries(loadout.filters.includeFacets, 'includeFacets');
        const excludeAsts = compileFacetQueries(effectiveExcludeTags, 'excludeTags');
        const facetIndex = await buildDeckCardFacetIndex(
          deps.decksService,
          userId,
          loadout.sources.deckIds,
        );

        filtered = filtered.filter((card) => {
          const facets =
            facetIndex.get(card.targetItemId) ??
            (card.senseId ? facetIndex.get(card.senseId) : undefined);

          if (!facets) {
            return smartTagAsts.length === 0 && includeAsts.length === 0;
          }

          if (
            smartTagAsts.length > 0 &&
            !smartTagAsts.some((ast) => matchesSmartTag(ast, facets))
          ) {
            return false;
          }

          if (includeAsts.length > 0 && !includeAsts.every((ast) => matchesSmartTag(ast, facets))) {
            return false;
          }

          if (excludeAsts.some((ast) => matchesSmartTag(ast, facets))) {
            return false;
          }

          return true;
        });
      }

      if (loadout.session.interleaveContrasts) {
        filtered = interleaveByGroup(filtered);
      }

      const selected: SrsCard[] = [];
      let newCount = 0;
      let reviewCount = 0;

      for (const card of filtered) {
        if (card.state === 'new') {
          if (!loadout.session.includeNew || newCount >= loadout.session.maxNew) {
            continue;
          }
          newCount++;
          selected.push(card);
        } else {
          if (reviewCount >= loadout.session.maxReviews) {
            continue;
          }
          reviewCount++;
          selected.push(card);
        }
      }

      const asOfDate = query.asOf ? new Date(query.asOf) : nowFn();
      const deckCardIds = Array.from(
        new Set(
          selected
            .filter((card) => card.targetItemType === 'deck_card')
            .map((card) => card.targetItemId),
        ),
      );
      const deckCardContentMap = await deps.decksService.getDeckCardsContentByIds(
        userId,
        deckCardIds,
      );

      const fallbackSenseIds = Array.from(
        new Set(
          selected.flatMap((card) => {
            if (card.targetItemType === 'deck_card' && deckCardContentMap.has(card.targetItemId)) {
              return [];
            }
            if (card.targetItemType === 'sense') {
              return [card.targetItemId];
            }
            return card.senseId ? [card.senseId] : [];
          }),
        ),
      );
      const senseContentMap =
        fallbackSenseIds.length > 0 && deps.lexiconService
          ? await deps.lexiconService.getSensesContentByIds(fallbackSenseIds)
          : new Map<string, StudyCardContent>();

      const emptyContent: StudyCardContent = {
        front: '',
        back: '',
        acceptedAnswers: [],
        languageCode: '',
        facets: { topics: [], grammar: [], userTags: [] },
      };

      const hydratedCards: LoadoutDueCard[] = await Promise.all(
        selected.map(async (card) => {
          const content =
            (card.targetItemType === 'deck_card'
              ? deckCardContentMap.get(card.targetItemId)
              : undefined) ??
            (card.targetItemType === 'sense'
              ? senseContentMap.get(card.targetItemId)
              : undefined) ??
            (card.senseId ? senseContentMap.get(card.senseId) : undefined) ??
            emptyContent;

          const preview = await deps.srsService.previewCard(card, asOfDate);
          return {
            ...card,
            content,
            preview,
          };
        }),
      );

      return {
        loadout,
        cards: hydratedCards,
        counts: {
          total: hydratedCards.length,
          newCount,
          reviewCount,
        },
      };
    },
  };
}
