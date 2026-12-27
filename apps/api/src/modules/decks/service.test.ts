import { describe, expect, test } from 'bun:test';
import { type CardFacets, type EnrollSrsCardsInput, flattenCardFacets } from '@qrim/shared';
import type { Database } from '../../db/client';
import { AppError, ForbiddenError, NotFoundError } from '../../lib/errors';
import type { SrsService } from '../srs';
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
    async listAllUserDecks(_db, userId) {
      return Array.from(deckStore.values()).filter((d) => !d.deletedAt && d.userId === userId);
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
    async findDeckCardsWithLanguageByIds(_db, userId, cardIds) {
      const idSet = new Set(cardIds);
      const results: Array<{ card: DeckCardRow; languageCode: string }> = [];
      for (const card of cardStore.values()) {
        if (card.deletedAt || !idSet.has(card.id)) continue;
        const deck = deckStore.get(card.deckId);
        if (!deck || deck.deletedAt || (deck.userId !== userId && !deck.isPublic)) continue;
        results.push({ card, languageCode: deck.languageCode });
      }
      return results;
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

    const imported = await service.importCrdsDeck('user-1', {
      yaml,
      isPublic: false,
      enrollSrs: true,
    });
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

  test('auto-enrolls SRS cards on addCard and importCrdsDeck unless enrollSrs is false', async () => {
    const repo = makeFakeDecksRepo();
    const enrolledCalls: Array<{ userId: string; input: EnrollSrsCardsInput }> = [];
    const enrolledKeys = new Set<string>();

    const srsService = {
      async enrollTarget(userId: string, input: EnrollSrsCardsInput) {
        enrolledCalls.push({ userId, input });
        let createdCount = 0;
        for (const spec of input.templates) {
          const key = `${userId}:${input.targetItemType}:${input.targetItemId}:${spec.skillTemplate}:${spec.direction ?? ''}`;
          if (!enrolledKeys.has(key)) {
            enrolledKeys.add(key);
            createdCount++;
          }
        }
        return { cards: [], createdCount };
      },
    } as unknown as SrsService;

    const service = createDecksService({ db: makeFakeDb(), repo, srsService });

    const deck = await service.createDeck('user-1', {
      languageCode: 'fr',
      title: 'Auto-enroll Test',
      description: '',
      isPublic: false,
    });

    const card1 = await service.addCard('user-1', deck.id, {
      front: 'bonjour',
      back: 'hello',
      acceptedAnswers: ['bonjour'],
      facets: { topics: [], grammar: [], userTags: [] },
      enrollSrs: true,
    });

    expect(enrolledCalls).toHaveLength(1);
    expect(enrolledCalls[0]?.input).toMatchObject({
      deckId: deck.id,
      targetItemType: 'deck_card',
      targetItemId: card1.id,
      siblingGroupKey: `deck_card:${card1.id}`,
      templates: [
        { skillTemplate: 'receptive_recall', direction: 'l2_to_l1' },
        { skillTemplate: 'productive_typed', direction: 'l1_to_l2' },
      ],
    });

    // Passing enrollSrs: false skips SRS enrollment
    await service.addCard('user-1', deck.id, {
      front: 'salut',
      back: 'hi',
      acceptedAnswers: ['salut'],
      facets: { topics: [], grammar: [], userTags: [] },
      enrollSrs: false,
    });
    expect(enrolledCalls).toHaveLength(1);

    // Explicit enrollDeck idempotently enrolls all active cards (only card2 is new)
    const enrollRes1 = await service.enrollDeck('user-1', deck.id, {});
    expect(enrollRes1).toEqual({
      deckId: deck.id,
      totalDeckCards: 2,
      createdSrsCardsCount: 2,
    });

    // Repeat call creates 0 duplicates
    const enrollRes2 = await service.enrollDeck('user-1', deck.id, {});
    expect(enrollRes2).toEqual({
      deckId: deck.id,
      totalDeckCards: 2,
      createdSrsCardsCount: 0,
    });

    // Ownership & missing deck checks
    await expect(service.enrollDeck('user-2', deck.id, {})).rejects.toBeInstanceOf(ForbiddenError);
    await expect(
      service.enrollDeck('user-1', '01950000-0000-7000-8000-000000000000', {}),
    ).rejects.toBeInstanceOf(NotFoundError);

    // crds import with enrollSrs: false skips enrollment; default true enrolls
    const yaml = `
title: Imported
language: fr
cards:
  - term: merci
    translations: [thank you]
`;
    const callsBeforeSkip = enrolledCalls.length;
    await service.importCrdsDeck('user-1', { yaml, isPublic: false, enrollSrs: false });
    expect(enrolledCalls).toHaveLength(callsBeforeSkip);

    await service.importCrdsDeck('user-1', { yaml, isPublic: false, enrollSrs: true });
    expect(enrolledCalls).toHaveLength(callsBeforeSkip + 1);
  });

  test('getDeckCardsContentByIds batch-hydrates owned and public deck cards', async () => {
    const repo = makeFakeDecksRepo();
    const service = createDecksService({ db: makeFakeDb(), repo });

    const deck = await service.createDeck('user-1', {
      languageCode: 'fr',
      title: 'Batch Lookup',
      description: '',
      isPublic: false,
    });
    const card = await service.addCard('user-1', deck.id, {
      front: 'chat',
      back: 'cat',
      acceptedAnswers: ['chat'],
      facets: { pos: 'noun', topics: ['animals'], grammar: [], userTags: [] },
      enrollSrs: false,
    });

    const contentMap = await service.getDeckCardsContentByIds('user-1', [card.id]);
    expect(contentMap.get(card.id)).toEqual({
      front: 'chat',
      back: 'cat',
      acceptedAnswers: ['chat'],
      languageCode: 'fr',
      facets: { pos: 'noun', topics: ['animals'], grammar: [], userTags: [] },
    });

    // Private deck cards are hidden from other users
    const otherMap = await service.getDeckCardsContentByIds('user-2', [card.id]);
    expect(otherMap.size).toBe(0);
  });
});
