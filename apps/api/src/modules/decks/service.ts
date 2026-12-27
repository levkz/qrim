import {
  type CrdsImportRequest,
  type CrdsImportResponse,
  CrdsRawDeckSchema,
  type CreateDeckCardInput,
  type CreateDeckInput,
  type CreateSmartTagInput,
  type CsvImportRequest,
  type CsvImportResponse,
  CsvParseError,
  type Deck,
  type DeckCard,
  type DeckCardPage,
  type DeckDetail,
  type DeckExportBundle,
  type DeckPage,
  type EnrollDeckRequest,
  type EnrollDeckResponse,
  type FacetAggregate,
  type SmartTag,
  type StudyCardContent,
  type UpdateDeckCardInput,
  type UpdateDeckInput,
  createId,
  mapCrdsDeckToCreateInputs,
  matchesSmartTag,
  normalizeNfc,
  parseCsvDeck,
  parseSmartTagQuery,
} from '@qrim/shared';
import type { Database } from '../../db/client';
import { writeOutboxEvent } from '../../db/outbox';
import { AppError, ForbiddenError, NotFoundError } from '../../lib/errors';
import type { SrsService } from '../srs';
import type { DecksRepository } from './repository';
import type { DeckCardRow, DeckFacetRow, DeckRow, SmartTagRow } from './schema';

export interface DecksService {
  listDecks(userId: string, options: { cursor?: string; limit: number }): Promise<DeckPage>;
  getDeck(userId: string, deckId: string): Promise<DeckDetail>;
  createDeck(userId: string, input: CreateDeckInput): Promise<DeckDetail>;
  updateDeck(userId: string, deckId: string, input: UpdateDeckInput): Promise<DeckDetail>;
  deleteDeck(userId: string, deckId: string): Promise<void>;

  listDeckCards(
    userId: string,
    deckId: string,
    options: { cursor?: string; limit: number; smartTagId?: string },
  ): Promise<DeckCardPage>;
  addCard(userId: string, deckId: string, input: CreateDeckCardInput): Promise<DeckCard>;
  updateCard(
    userId: string,
    deckId: string,
    cardId: string,
    input: UpdateDeckCardInput,
  ): Promise<DeckCard>;
  deleteCard(userId: string, deckId: string, cardId: string): Promise<void>;

  listSmartTags(userId: string): Promise<SmartTag[]>;
  createSmartTag(userId: string, input: CreateSmartTagInput): Promise<SmartTag>;
  deleteSmartTag(userId: string, id: string): Promise<void>;

  importCrdsDeck(userId: string, input: CrdsImportRequest): Promise<CrdsImportResponse>;
  importCsvDeck(userId: string, input: CsvImportRequest): Promise<CsvImportResponse>;
  exportDeck(userId: string, deckId: string): Promise<DeckExportBundle>;
  getUserDecksForExport(userId: string): Promise<DeckExportBundle[]>;
  enrollDeck(userId: string, deckId: string, input: EnrollDeckRequest): Promise<EnrollDeckResponse>;
  getDeckCardsContentByIds(
    userId: string,
    cardIds: string[],
  ): Promise<Map<string, StudyCardContent>>;
}

export type CreateDecksServiceDeps = {
  db: Database;
  repo: DecksRepository;
  srsService?: SrsService;
};

function toDeck(row: DeckRow): Deck {
  return {
    id: row.id,
    userId: row.userId,
    languageCode: row.languageCode,
    title: row.title,
    description: row.description,
    isPublic: row.isPublic,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toDeckCard(row: DeckCardRow): DeckCard {
  return {
    id: row.id,
    deckId: row.deckId,
    senseId: row.senseId,
    front: row.front,
    back: row.back,
    acceptedAnswers: row.acceptedAnswers,
    facets: row.facets,
    position: row.position,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toFacetAggregate(row: DeckFacetRow): FacetAggregate {
  return {
    facetKey: row.facetKey,
    facetValue: row.facetValue,
    cardCount: row.cardCount,
  };
}

function toSmartTag(row: SmartTagRow): SmartTag {
  return {
    id: row.id,
    userId: row.userId,
    name: row.name,
    query: row.query,
    parsedAst: row.parsedAst,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

async function requireDeckAccess(
  repo: DecksRepository,
  db: Database,
  userId: string,
  deckId: string,
  mode: 'read' | 'write',
): Promise<DeckRow> {
  const deck = await repo.findDeckById(db, deckId);
  if (!deck) {
    throw new NotFoundError('Deck', deckId);
  }
  if (mode === 'write' && deck.userId !== userId) {
    throw new ForbiddenError('You do not own this deck');
  }
  if (mode === 'read' && !deck.isPublic && deck.userId !== userId) {
    throw new ForbiddenError('You do not have access to this private deck');
  }
  return deck;
}

async function enrollDeckCardsInSrs(
  srsService: SrsService,
  userId: string,
  deckId: string,
  cards: ReadonlyArray<{ id: string; senseId: string | null }>,
  options?: EnrollDeckRequest,
): Promise<number> {
  const templates = options?.templates ?? [
    { skillTemplate: 'receptive_recall', direction: 'l2_to_l1' },
    { skillTemplate: 'productive_typed', direction: 'l1_to_l2' },
  ];
  let createdCount = 0;
  for (const card of cards) {
    const res = await srsService.enrollTarget(userId, {
      deckId,
      targetItemType: 'deck_card',
      targetItemId: card.id,
      senseId: card.senseId,
      siblingGroupKey: card.senseId ? `sense:${card.senseId}` : `deck_card:${card.id}`,
      desiredRetention: options?.desiredRetention ?? 0.9,
      templates,
    });
    createdCount += res.createdCount;
  }
  return createdCount;
}

/**
 * Decks domain service: deck CRUD, typed facets, materialized aggregates, smart tags, and crds import.
 */
export function createDecksService(deps: CreateDecksServiceDeps): DecksService {
  return {
    async listDecks(userId, options) {
      const rows = await deps.repo.listDecks(deps.db, userId, options);
      const hasMore = rows.length > options.limit;
      const pageRows = hasMore ? rows.slice(0, options.limit) : rows;
      const last = pageRows[pageRows.length - 1];
      return {
        items: pageRows.map(toDeck),
        nextCursor: hasMore && last ? last.id : null,
      };
    },

    async getDeck(userId, deckId) {
      const deck = await requireDeckAccess(deps.repo, deps.db, userId, deckId, 'read');
      const [facets, cards] = await Promise.all([
        deps.repo.listDeckFacets(deps.db, deckId),
        deps.repo.listAllActiveDeckCards(deps.db, deckId),
      ]);
      return {
        ...toDeck(deck),
        facets: facets.map(toFacetAggregate),
        cardCount: cards.length,
      };
    },

    async createDeck(userId, input) {
      return deps.db.transaction(async (tx) => {
        const deckId = createId();
        const created = await deps.repo.createDeck(tx, {
          id: deckId,
          userId,
          languageCode: normalizeNfc(input.languageCode),
          title: normalizeNfc(input.title),
          description: normalizeNfc(input.description),
          isPublic: input.isPublic,
        });
        await writeOutboxEvent(tx, {
          eventType: 'decks.deck_created',
          aggregateId: deckId,
          payload: { deckId, userId },
        });
        return {
          ...toDeck(created),
          facets: [],
          cardCount: 0,
        };
      });
    },

    async updateDeck(userId, deckId, input) {
      await requireDeckAccess(deps.repo, deps.db, userId, deckId, 'write');
      const updated = await deps.db.transaction(async (tx) => {
        const row = await deps.repo.updateDeck(tx, deckId, {
          ...(input.languageCode !== undefined
            ? { languageCode: normalizeNfc(input.languageCode) }
            : {}),
          ...(input.title !== undefined ? { title: normalizeNfc(input.title) } : {}),
          ...(input.description !== undefined
            ? { description: normalizeNfc(input.description) }
            : {}),
          ...(input.isPublic !== undefined ? { isPublic: input.isPublic } : {}),
        });
        if (!row) {
          throw new NotFoundError('Deck', deckId);
        }
        await writeOutboxEvent(tx, {
          eventType: 'decks.deck_updated',
          aggregateId: deckId,
          payload: { deckId, userId },
        });
        return row;
      });
      const [facets, cards] = await Promise.all([
        deps.repo.listDeckFacets(deps.db, deckId),
        deps.repo.listAllActiveDeckCards(deps.db, deckId),
      ]);
      return {
        ...toDeck(updated),
        facets: facets.map(toFacetAggregate),
        cardCount: cards.length,
      };
    },

    async deleteDeck(userId, deckId) {
      await requireDeckAccess(deps.repo, deps.db, userId, deckId, 'write');
      await deps.db.transaction(async (tx) => {
        await deps.repo.softDeleteDeck(tx, deckId);
        await writeOutboxEvent(tx, {
          eventType: 'decks.deck_deleted',
          aggregateId: deckId,
          payload: { deckId, userId },
        });
      });
    },

    async listDeckCards(userId, deckId, options) {
      await requireDeckAccess(deps.repo, deps.db, userId, deckId, 'read');

      if (options.smartTagId) {
        const tag = await deps.repo.findSmartTagById(deps.db, options.smartTagId);
        if (!tag || tag.userId !== userId) {
          throw new NotFoundError('SmartTag', options.smartTagId);
        }
        const allCards = await deps.repo.listAllActiveDeckCards(deps.db, deckId);
        const filtered = allCards.filter((c) => matchesSmartTag(tag.parsedAst, c.facets));
        const startIdx = options.cursor
          ? filtered.findIndex((c) => c.id > (options.cursor ?? ''))
          : 0;
        const sliceStart = startIdx === -1 ? filtered.length : startIdx;
        const page = filtered.slice(sliceStart, sliceStart + options.limit);
        const hasMore = sliceStart + options.limit < filtered.length;
        const last = page[page.length - 1];
        return {
          items: page.map(toDeckCard),
          nextCursor: hasMore && last ? last.id : null,
        };
      }

      const rows = await deps.repo.listDeckCards(deps.db, deckId, options);
      const hasMore = rows.length > options.limit;
      const pageRows = hasMore ? rows.slice(0, options.limit) : rows;
      const last = pageRows[pageRows.length - 1];
      return {
        items: pageRows.map(toDeckCard),
        nextCursor: hasMore && last ? last.id : null,
      };
    },

    async addCard(userId, deckId, input) {
      await requireDeckAccess(deps.repo, deps.db, userId, deckId, 'write');
      const card = await deps.db.transaction(async (tx) => {
        const cardId = createId();
        const created = await deps.repo.createDeckCard(tx, {
          id: cardId,
          deckId,
          senseId: input.senseId ?? null,
          front: normalizeNfc(input.front),
          back: normalizeNfc(input.back),
          acceptedAnswers: input.acceptedAnswers.map(normalizeNfc),
          facets: input.facets,
          position: input.position ?? 0,
        });
        await deps.repo.recomputeDeckFacets(tx, deckId);
        await writeOutboxEvent(tx, {
          eventType: 'decks.card_added',
          aggregateId: deckId,
          payload: { deckId, cardId },
        });
        return toDeckCard(created);
      });

      if (input.enrollSrs !== false && deps.srsService) {
        await enrollDeckCardsInSrs(deps.srsService, userId, deckId, [card]);
      }

      return card;
    },

    async updateCard(userId, deckId, cardId, input) {
      await requireDeckAccess(deps.repo, deps.db, userId, deckId, 'write');
      const existing = await deps.repo.findDeckCardById(deps.db, deckId, cardId);
      if (!existing) {
        throw new NotFoundError('DeckCard', cardId);
      }

      return deps.db.transaction(async (tx) => {
        const updated = await deps.repo.updateDeckCard(tx, cardId, {
          ...(input.senseId !== undefined ? { senseId: input.senseId } : {}),
          ...(input.front !== undefined ? { front: normalizeNfc(input.front) } : {}),
          ...(input.back !== undefined ? { back: normalizeNfc(input.back) } : {}),
          ...(input.acceptedAnswers !== undefined
            ? { acceptedAnswers: input.acceptedAnswers.map(normalizeNfc) }
            : {}),
          ...(input.facets !== undefined ? { facets: input.facets } : {}),
          ...(input.position !== undefined ? { position: input.position } : {}),
        });
        if (!updated) {
          throw new NotFoundError('DeckCard', cardId);
        }
        await deps.repo.recomputeDeckFacets(tx, deckId);
        return toDeckCard(updated);
      });
    },

    async deleteCard(userId, deckId, cardId) {
      await requireDeckAccess(deps.repo, deps.db, userId, deckId, 'write');
      const existing = await deps.repo.findDeckCardById(deps.db, deckId, cardId);
      if (!existing) {
        throw new NotFoundError('DeckCard', cardId);
      }
      await deps.db.transaction(async (tx) => {
        await deps.repo.softDeleteDeckCard(tx, cardId);
        await deps.repo.recomputeDeckFacets(tx, deckId);
      });
    },

    async listSmartTags(userId) {
      const rows = await deps.repo.listSmartTags(deps.db, userId);
      return rows.map(toSmartTag);
    },

    async createSmartTag(userId, input) {
      let parsedAst: SmartTag['parsedAst'];
      try {
        parsedAst = parseSmartTagQuery(input.query);
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Invalid smart tag query';
        throw new AppError(422, 'INVALID_SMART_TAG_QUERY', message);
      }

      const row = await deps.repo.createSmartTag(deps.db, {
        id: createId(),
        userId,
        name: normalizeNfc(input.name),
        query: input.query.trim(),
        parsedAst,
      });
      return toSmartTag(row);
    },

    async deleteSmartTag(userId, id) {
      const existing = await deps.repo.findSmartTagById(deps.db, id);
      if (!existing) {
        throw new NotFoundError('SmartTag', id);
      }
      if (existing.userId !== userId) {
        throw new ForbiddenError('You do not own this smart tag');
      }
      await deps.repo.softDeleteSmartTag(deps.db, id);
    },

    async importCrdsDeck(userId, input) {
      let rawParsed: unknown;
      try {
        rawParsed = Bun.YAML.parse(input.yaml);
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Invalid YAML syntax';
        throw new AppError(422, 'INVALID_YAML', `Failed to parse crds YAML: ${message}`);
      }

      const validated = CrdsRawDeckSchema.safeParse(rawParsed);
      if (!validated.success) {
        throw new AppError(422, 'INVALID_CRDS_DECK', 'YAML does not match crds deck schema', {
          issues: validated.error.issues,
        });
      }

      let mapped: ReturnType<typeof mapCrdsDeckToCreateInputs>;
      try {
        mapped = mapCrdsDeckToCreateInputs(validated.data, {
          ...(input.title !== undefined ? { title: input.title } : {}),
          ...(input.languageCode !== undefined ? { languageCode: input.languageCode } : {}),
          isPublic: input.isPublic,
        });
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Invalid crds deck entries';
        throw new AppError(422, 'INVALID_CRDS_DECK', message);
      }

      const imported = await deps.db.transaction(async (tx) => {
        const deckId = createId();
        const createdDeck = await deps.repo.createDeck(tx, {
          id: deckId,
          userId,
          languageCode: normalizeNfc(mapped.deck.languageCode),
          title: normalizeNfc(mapped.deck.title),
          description: normalizeNfc(mapped.deck.description),
          isPublic: mapped.deck.isPublic,
        });

        const cardRows = await deps.repo.createDeckCards(
          tx,
          mapped.cards.map((c, idx) => ({
            id: createId(),
            deckId,
            senseId: null,
            front: normalizeNfc(c.front),
            back: normalizeNfc(c.back),
            acceptedAnswers: c.acceptedAnswers.map(normalizeNfc),
            facets: c.facets,
            position: c.position ?? idx,
          })),
        );

        const facetRows = await deps.repo.recomputeDeckFacets(tx, deckId);

        await writeOutboxEvent(tx, {
          eventType: 'decks.crds_imported',
          aggregateId: deckId,
          payload: {
            deckId,
            userId,
            importedCount: cardRows.length,
            expandedVariantsCount: mapped.expandedVariantsCount,
          },
        });

        return {
          response: {
            deck: {
              ...toDeck(createdDeck),
              facets: facetRows.map(toFacetAggregate),
              cardCount: cardRows.length,
            },
            importedCount: cardRows.length,
            expandedVariantsCount: mapped.expandedVariantsCount,
          },
          cardRows,
        };
      });

      if (input.enrollSrs !== false && deps.srsService && imported.cardRows.length > 0) {
        await enrollDeckCardsInSrs(
          deps.srsService,
          userId,
          imported.response.deck.id,
          imported.cardRows,
        );
      }

      return imported.response;
    },

    async importCsvDeck(userId, input) {
      let mapped: ReturnType<typeof parseCsvDeck>;
      try {
        mapped = parseCsvDeck(input.csv, {
          title: input.title,
          ...(input.description !== undefined ? { description: input.description } : {}),
          languageCode: input.languageCode,
          isPublic: input.isPublic,
          hasHeader: input.hasHeader,
          expandVariants: input.expandVariants,
          enrollSrs: input.enrollSrs,
        });
      } catch (err) {
        if (err instanceof CsvParseError) {
          throw new AppError(422, 'INVALID_CSV', err.message, { row: err.row });
        }
        const message = err instanceof Error ? err.message : 'Invalid CSV';
        throw new AppError(422, 'INVALID_CSV', message);
      }

      const imported = await deps.db.transaction(async (tx) => {
        const deckId = createId();
        const createdDeck = await deps.repo.createDeck(tx, {
          id: deckId,
          userId,
          languageCode: normalizeNfc(mapped.deck.languageCode),
          title: normalizeNfc(mapped.deck.title),
          description: normalizeNfc(mapped.deck.description),
          isPublic: mapped.deck.isPublic,
        });

        const cardRows = await deps.repo.createDeckCards(
          tx,
          mapped.cards.map((c, idx) => ({
            id: createId(),
            deckId,
            senseId: null,
            front: normalizeNfc(c.front),
            back: normalizeNfc(c.back),
            acceptedAnswers: c.acceptedAnswers.map(normalizeNfc),
            facets: c.facets,
            position: c.position ?? idx,
          })),
        );

        const facetRows = await deps.repo.recomputeDeckFacets(tx, deckId);

        await writeOutboxEvent(tx, {
          eventType: 'decks.csv_imported',
          aggregateId: deckId,
          payload: {
            deckId,
            userId,
            importedCount: cardRows.length,
            expandedVariantsCount: mapped.expandedVariantsCount,
          },
        });

        return {
          response: {
            deck: {
              ...toDeck(createdDeck),
              facets: facetRows.map(toFacetAggregate),
              cardCount: cardRows.length,
            },
            importedCount: cardRows.length,
            expandedVariantsCount: mapped.expandedVariantsCount,
          },
          cardRows,
        };
      });

      if (input.enrollSrs !== false && deps.srsService && imported.cardRows.length > 0) {
        await enrollDeckCardsInSrs(
          deps.srsService,
          userId,
          imported.response.deck.id,
          imported.cardRows,
        );
      }

      return imported.response;
    },

    async exportDeck(userId, deckId) {
      const deck = await requireDeckAccess(deps.repo, deps.db, userId, deckId, 'read');
      const [cards, facets] = await Promise.all([
        deps.repo.listAllActiveDeckCards(deps.db, deckId),
        deps.repo.listDeckFacets(deps.db, deckId),
      ]);
      return {
        deck: toDeck(deck),
        cards: cards.map(toDeckCard),
        facets: facets.map(toFacetAggregate),
        exportedAt: new Date().toISOString(),
      };
    },

    async getUserDecksForExport(userId) {
      const userDecks = await deps.repo.listAllUserDecks(deps.db, userId);
      const bundles: DeckExportBundle[] = [];
      for (const d of userDecks) {
        const [cards, facets] = await Promise.all([
          deps.repo.listAllActiveDeckCards(deps.db, d.id),
          deps.repo.listDeckFacets(deps.db, d.id),
        ]);
        bundles.push({
          deck: toDeck(d),
          cards: cards.map(toDeckCard),
          facets: facets.map(toFacetAggregate),
          exportedAt: new Date().toISOString(),
        });
      }
      return bundles;
    },

    async enrollDeck(userId, deckId, input) {
      await requireDeckAccess(deps.repo, deps.db, userId, deckId, 'write');
      if (!deps.srsService) {
        throw new AppError(500, 'SERVICE_UNCONFIGURED', 'SRS service is not configured');
      }
      const cards = await deps.repo.listAllActiveDeckCards(deps.db, deckId);
      const createdSrsCardsCount = await enrollDeckCardsInSrs(
        deps.srsService,
        userId,
        deckId,
        cards,
        input,
      );
      return {
        deckId,
        totalDeckCards: cards.length,
        createdSrsCardsCount,
      };
    },

    async getDeckCardsContentByIds(userId, cardIds) {
      const result = new Map<string, StudyCardContent>();
      if (cardIds.length === 0) {
        return result;
      }
      const rows = await deps.repo.findDeckCardsWithLanguageByIds(deps.db, userId, cardIds);
      for (const { card, languageCode } of rows) {
        result.set(card.id, {
          front: card.front,
          back: card.back,
          acceptedAnswers: card.acceptedAnswers,
          languageCode,
          facets: card.facets,
        });
      }
      return result;
    },
  };
}
