import { type CardFacets, flattenCardFacets } from '@qrim/shared';
import { and, asc, eq, gt, inArray, isNull, or } from 'drizzle-orm';
import type { Database, Transaction } from '../../db/client';

type Db = Database | Transaction;
import {
  type DeckCardRow,
  type DeckFacetRow,
  type DeckRow,
  type NewDeckCardRow,
  type NewDeckRow,
  type NewSmartTagRow,
  type SmartTagRow,
  deckCards,
  deckFacets,
  decks,
  smartTags,
} from './schema';

export interface DecksRepository {
  listDecks(
    db: Db,
    userId: string,
    options: { cursor?: string; limit: number },
  ): Promise<DeckRow[]>;
  listAllUserDecks(db: Db, userId: string): Promise<DeckRow[]>;
  findDeckById(db: Db, deckId: string): Promise<DeckRow | null>;
  createDeck(db: Db, row: NewDeckRow): Promise<DeckRow>;
  updateDeck(
    db: Db,
    deckId: string,
    patch: Partial<Pick<NewDeckRow, 'languageCode' | 'title' | 'description' | 'isPublic'>>,
  ): Promise<DeckRow | null>;
  softDeleteDeck(db: Db, deckId: string): Promise<void>;

  listDeckCards(
    db: Db,
    deckId: string,
    options: { cursor?: string; limit: number },
  ): Promise<DeckCardRow[]>;
  listAllActiveDeckCards(db: Db, deckId: string): Promise<DeckCardRow[]>;
  findDeckCardsWithLanguageByIds(
    db: Db,
    userId: string,
    cardIds: string[],
  ): Promise<Array<{ card: DeckCardRow; languageCode: string }>>;
  findDeckCardById(db: Db, deckId: string, cardId: string): Promise<DeckCardRow | null>;
  createDeckCard(db: Db, row: NewDeckCardRow): Promise<DeckCardRow>;
  createDeckCards(db: Db, rows: NewDeckCardRow[]): Promise<DeckCardRow[]>;
  updateDeckCard(
    db: Db,
    cardId: string,
    patch: Partial<
      Pick<NewDeckCardRow, 'senseId' | 'front' | 'back' | 'acceptedAnswers' | 'facets' | 'position'>
    >,
  ): Promise<DeckCardRow | null>;
  softDeleteDeckCard(db: Db, cardId: string): Promise<void>;

  listDeckFacets(db: Db, deckId: string): Promise<DeckFacetRow[]>;
  recomputeDeckFacets(db: Db, deckId: string): Promise<DeckFacetRow[]>;

  listSmartTags(db: Db, userId: string): Promise<SmartTagRow[]>;
  findSmartTagById(db: Db, id: string): Promise<SmartTagRow | null>;
  createSmartTag(db: Db, row: NewSmartTagRow): Promise<SmartTagRow>;
  softDeleteSmartTag(db: Db, id: string): Promise<void>;
}

/** Drizzle-backed repository for decks, cards, materialized facets, and smart tags. */
export function createDecksRepository(): DecksRepository {
  return {
    async listDecks(db, userId, options) {
      const conditions = [
        isNull(decks.deletedAt),
        or(eq(decks.userId, userId), eq(decks.isPublic, true)),
      ];
      if (options.cursor) {
        conditions.push(gt(decks.id, options.cursor));
      }
      return db
        .select()
        .from(decks)
        .where(and(...conditions))
        .orderBy(asc(decks.id))
        .limit(options.limit + 1);
    },

    async listAllUserDecks(db, userId) {
      return db
        .select()
        .from(decks)
        .where(and(eq(decks.userId, userId), isNull(decks.deletedAt)))
        .orderBy(asc(decks.createdAt));
    },

    async findDeckById(db, deckId) {
      const [row] = await db
        .select()
        .from(decks)
        .where(and(eq(decks.id, deckId), isNull(decks.deletedAt)))
        .limit(1);
      return row ?? null;
    },

    async createDeck(db, row) {
      const [created] = await db.insert(decks).values(row).returning();
      if (!created) {
        throw new Error('Failed to create deck');
      }
      return created;
    },

    async updateDeck(db, deckId, patch) {
      const [updated] = await db
        .update(decks)
        .set({ ...patch, updatedAt: new Date() })
        .where(and(eq(decks.id, deckId), isNull(decks.deletedAt)))
        .returning();
      return updated ?? null;
    },

    async softDeleteDeck(db, deckId) {
      await db
        .update(decks)
        .set({ deletedAt: new Date(), updatedAt: new Date() })
        .where(and(eq(decks.id, deckId), isNull(decks.deletedAt)));
    },

    async listDeckCards(db, deckId, options) {
      const conditions = [eq(deckCards.deckId, deckId), isNull(deckCards.deletedAt)];
      if (options.cursor) {
        conditions.push(gt(deckCards.id, options.cursor));
      }
      return db
        .select()
        .from(deckCards)
        .where(and(...conditions))
        .orderBy(asc(deckCards.position), asc(deckCards.id))
        .limit(options.limit + 1);
    },

    async listAllActiveDeckCards(db, deckId) {
      return db
        .select()
        .from(deckCards)
        .where(and(eq(deckCards.deckId, deckId), isNull(deckCards.deletedAt)))
        .orderBy(asc(deckCards.position), asc(deckCards.id));
    },

    async findDeckCardsWithLanguageByIds(db, userId, cardIds) {
      if (cardIds.length === 0) {
        return [];
      }
      const rows = await db
        .select({
          card: deckCards,
          languageCode: decks.languageCode,
        })
        .from(deckCards)
        .innerJoin(decks, eq(deckCards.deckId, decks.id))
        .where(
          and(
            inArray(deckCards.id, cardIds),
            isNull(deckCards.deletedAt),
            isNull(decks.deletedAt),
            or(eq(decks.userId, userId), eq(decks.isPublic, true)),
          ),
        );
      return rows;
    },

    async findDeckCardById(db, deckId, cardId) {
      const [row] = await db
        .select()
        .from(deckCards)
        .where(
          and(eq(deckCards.id, cardId), eq(deckCards.deckId, deckId), isNull(deckCards.deletedAt)),
        )
        .limit(1);
      return row ?? null;
    },

    async createDeckCard(db, row) {
      const [created] = await db.insert(deckCards).values(row).returning();
      if (!created) {
        throw new Error('Failed to create deck card');
      }
      return created;
    },

    async createDeckCards(db, rows) {
      if (rows.length === 0) {
        return [];
      }
      return db.insert(deckCards).values(rows).returning();
    },

    async updateDeckCard(db, cardId, patch) {
      const [updated] = await db
        .update(deckCards)
        .set({ ...patch, updatedAt: new Date() })
        .where(and(eq(deckCards.id, cardId), isNull(deckCards.deletedAt)))
        .returning();
      return updated ?? null;
    },

    async softDeleteDeckCard(db, cardId) {
      await db
        .update(deckCards)
        .set({ deletedAt: new Date(), updatedAt: new Date() })
        .where(and(eq(deckCards.id, cardId), isNull(deckCards.deletedAt)));
    },

    async listDeckFacets(db, deckId) {
      return db
        .select()
        .from(deckFacets)
        .where(eq(deckFacets.deckId, deckId))
        .orderBy(asc(deckFacets.facetKey), asc(deckFacets.facetValue));
    },

    async recomputeDeckFacets(db, deckId) {
      const cards = await db
        .select({ facets: deckCards.facets })
        .from(deckCards)
        .where(and(eq(deckCards.deckId, deckId), isNull(deckCards.deletedAt)));

      const counts = new Map<string, { facetKey: string; facetValue: string; cardCount: number }>();
      for (const card of cards) {
        const pairs = flattenCardFacets(card.facets as CardFacets);
        for (const { key, value } of pairs) {
          const composite = `${key}\0${value}`;
          const existing = counts.get(composite);
          if (existing) {
            existing.cardCount++;
          } else {
            counts.set(composite, { facetKey: key, facetValue: value, cardCount: 1 });
          }
        }
      }

      await db.delete(deckFacets).where(eq(deckFacets.deckId, deckId));
      const nextRows = Array.from(counts.values()).map((c) => ({
        deckId,
        facetKey: c.facetKey,
        facetValue: c.facetValue,
        cardCount: c.cardCount,
      }));
      if (nextRows.length === 0) {
        return [];
      }
      return db.insert(deckFacets).values(nextRows).returning();
    },

    async listSmartTags(db, userId) {
      return db
        .select()
        .from(smartTags)
        .where(and(eq(smartTags.userId, userId), isNull(smartTags.deletedAt)))
        .orderBy(asc(smartTags.name));
    },

    async findSmartTagById(db, id) {
      const [row] = await db
        .select()
        .from(smartTags)
        .where(and(eq(smartTags.id, id), isNull(smartTags.deletedAt)))
        .limit(1);
      return row ?? null;
    },

    async createSmartTag(db, row) {
      const [created] = await db.insert(smartTags).values(row).returning();
      if (!created) {
        throw new Error('Failed to create smart tag');
      }
      return created;
    },

    async softDeleteSmartTag(db, id) {
      await db
        .update(smartTags)
        .set({ deletedAt: new Date(), updatedAt: new Date() })
        .where(and(eq(smartTags.id, id), isNull(smartTags.deletedAt)));
    },
  };
}
