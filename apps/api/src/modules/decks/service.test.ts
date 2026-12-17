import { describe, expect, test } from 'bun:test';
import { type CardFacets, flattenCardFacets } from '@qrim/shared';
import type { Database } from '../../db/client';
import { AppError, ForbiddenError } from '../../lib/errors';
import type { DecksRepository } from './repository';
import type { DeckCardRow, DeckFacetRow, DeckRow, SmartTagRow } from './schema';
import { createDecksService } from './service';

function makeFakeDecksRepo(): DecksRepository {
  const deckStore = new Map<string, DeckRow>();
  const cardStore = new Map<string, DeckCardRow>();
  const facetStore = new Map<string, DeckFacetRow[]>();
  const tagStore = new Map<string, SmartTagRow>();
  const now = new Date('2026-12-16T18:00:00.000Z');

  return {
    async listDecks(_db, userId, options) {
      return Array.from(deckStore.values())
        .filter((d) => !d.deletedAt && (d.userId === userId || d.isPublic))
        .slice(0, options.limit + 1);
    },
    async findDeckById(_db, deckId) {
      const d = deckStore.get(deckId);
      return d && !d.deletedAt ? d : null;
    },
    async createDeck(_db, row) {
      const created: DeckRow = {
        id: row.id,
        userId: row.userId,
        languageCode: row.languageCode,
        title: row.title,
        description: row.description ?? '',
        isPublic: row.isPublic ?? false,
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      };
      deckStore.set(created.id, created);
      return created;
    },
    async updateDeck(_db, deckId, patch) {
      const current = deckStore.get(deckId);
      if (!current || current.deletedAt) return null;
      const updated: DeckRow = {
        ...current,
        ...(patch.languageCode !== undefined ? { languageCode: patch.languageCode } : {}),
        ...(patch.title !== undefined ? { title: patch.title } : {}),
        ...(patch.description !== undefined ? { description: patch.description } : {}),
        ...(patch.isPublic !== undefined ? { isPublic: patch.isPublic } : {}),
        updatedAt: now,
      };
      deckStore.set(deckId, updated);
      return updated;
    },
    async softDeleteDeck(_db, deckId) {
      const current = deckStore.get(deckId);
      if (current) deckStore.set(deckId, { ...current, deletedAt: now });
    },
    async listDeckCards(_db, deckId, options) {
      return Array.from(cardStore.values())
        .filter((c) => c.deckId === deckId && !c.deletedAt)
        .slice(0, options.limit + 1);
    },
    async listAllActiveDeckCards(_db, deckId) {
      return Array.from(cardStore.values()).filter((c) => c.deckId === deckId && !c.deletedAt);
    },
    async findDeckCardById(_db, deckId, cardId) {
      const c = cardStore.get(cardId);
      return c && c.deckId === deckId && !c.deletedAt ? c : null;
    },
    async createDeckCard(_db, row) {
      const created: DeckCardRow = {
        id: row.id,
        deckId: row.deckId,
        senseId: row.senseId ?? null,
        front: row.front,
        back: row.back,
        acceptedAnswers: row.acceptedAnswers ?? [],
        facets: row.facets ?? { topics: [], grammar: [], userTags: [] },
        position: row.position ?? 0,
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      };
      cardStore.set(created.id, created);
      return created;
    },
    async createDeckCards(_db, rows) {
      return rows.map((row) => {
        const created: DeckCardRow = {
          id: row.id,
          deckId: row.deckId,
          senseId: row.senseId ?? null,
          front: row.front,
          back: row.back,
          acceptedAnswers: row.acceptedAnswers ?? [],
          facets: row.facets ?? { topics: [], grammar: [], userTags: [] },
          position: row.position ?? 0,
          createdAt: now,
          updatedAt: now,
          deletedAt: null,
        };
        cardStore.set(created.id, created);
        return created;
      });
    },
    async updateDeckCard(_db, cardId, patch) {
      const current = cardStore.get(cardId);
      if (!current || current.deletedAt) return null;
      const updated: DeckCardRow = {
        ...current,
        ...(patch.senseId !== undefined ? { senseId: patch.senseId } : {}),
        ...(patch.front !== undefined ? { front: patch.front } : {}),
        ...(patch.back !== undefined ? { back: patch.back } : {}),
        ...(patch.acceptedAnswers !== undefined ? { acceptedAnswers: patch.acceptedAnswers } : {}),
        ...(patch.facets !== undefined ? { facets: patch.facets } : {}),
        ...(patch.position !== undefined ? { position: patch.position } : {}),
        updatedAt: now,
      };
      cardStore.set(cardId, updated);
      return updated;
    },
    async softDeleteDeckCard(_db, cardId) {
      const current = cardStore.get(cardId);
      if (current) cardStore.set(cardId, { ...current, deletedAt: now });
    },
    async listDeckFacets(_db, deckId) {
      return facetStore.get(deckId) ?? [];
    },
    async recomputeDeckFacets(_db, deckId) {
      const active = Array.from(cardStore.values()).filter(
        (c) => c.deckId === deckId && !c.deletedAt,
      );
      const counts = new Map<string, DeckFacetRow>();
      for (const card of active) {
        for (const { key, value } of flattenCardFacets(card.facets as CardFacets)) {
          const k = `${key}\0${value}`;
          const existing = counts.get(k);
          if (existing) {
            existing.cardCount++;
          } else {
            counts.set(k, { deckId, facetKey: key, facetValue: value, cardCount: 1 });
          }
        }
      }
      const next = Array.from(counts.values());
      facetStore.set(deckId, next);
      return next;
    },
    async listSmartTags(_db, userId) {
      return Array.from(tagStore.values()).filter((t) => t.userId === userId && !t.deletedAt);
    },
    async findSmartTagById(_db, id) {
      const t = tagStore.get(id);
      return t && !t.deletedAt ? t : null;
    },
    async createSmartTag(_db, row) {
      const created: SmartTagRow = {
        id: row.id,
        userId: row.userId,
        name: row.name,
        query: row.query,
        parsedAst: row.parsedAst,
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      };
      tagStore.set(created.id, created);
      return created;
    },
    async softDeleteSmartTag(_db, id) {
      const current = tagStore.get(id);
      if (current) tagStore.set(id, { ...current, deletedAt: now });
    },
  };
}

function makeFakeDb(): Database {
  const fakeDb = {
    insert() {
      return {
        values() {
          return Promise.resolve();
        },
      };
    },
    async transaction<T>(fn: (tx: Database) => Promise<T>): Promise<T> {
      return fn(fakeDb as unknown as Database);
    },
  };
  return fakeDb as unknown as Database;
}

describe('DecksService', () => {
  test('imports crds YAML deck, materializes facets, and filters via smart tag', async () => {
    const repo = makeFakeDecksRepo();
    const service = createDecksService({ db: makeFakeDb(), repo });

    const yaml = `
title: French Essentials
language: fr
cards:
  - term: mang[er/ez]
    translations:
      - to eat
    tags:
      - pos:verb
      - cefr:A1
      - topic:food
  - term: petit(e)
    translations:
      - small
    tags:
      - pos:adjective
      - cefr:A1
`;

    const imported = await service.importCrdsDeck('user-1', { yaml, isPublic: false });
    expect(imported.importedCount).toBe(2);
    expect(imported.expandedVariantsCount).toBe(4);
    expect(imported.deck.cardCount).toBe(2);
    expect(imported.deck.facets).toContainEqual({
      facetKey: 'cefr',
      facetValue: 'A1',
      cardCount: 2,
    });
    expect(imported.deck.facets).toContainEqual({
      facetKey: 'pos',
      facetValue: 'verb',
      cardCount: 1,
    });

    const tag = await service.createSmartTag('user-1', {
      name: 'A1 Verbs',
      query: 'pos:verb AND cefr:A1',
    });

    const filtered = await service.listDeckCards('user-1', imported.deck.id, {
      limit: 50,
      smartTagId: tag.id,
    });
    expect(filtered.items).toHaveLength(1);
    expect(filtered.items[0]?.front).toBe('manger');
  });

  test('enforces deck ownership and rejects invalid smart tag queries', async () => {
    const repo = makeFakeDecksRepo();
    const service = createDecksService({ db: makeFakeDb(), repo });

    const created = await service.createDeck('user-1', {
      languageCode: 'fr',
      title: 'Private Deck',
      description: '',
      isPublic: false,
    });

    await expect(service.getDeck('user-2', created.id)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(
      service.createSmartTag('user-1', { name: 'Bad', query: 'invalid_token' }),
    ).rejects.toBeInstanceOf(AppError);
  });
});
