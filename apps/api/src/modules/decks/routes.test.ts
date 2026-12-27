import { describe, expect, test } from 'bun:test';
import {
  type CardFacets,
  CsvImportResponseSchema,
  DeckCardSchema,
  DeckDetailSchema,
  DeckExportBundleSchema,
  EnrollDeckResponseSchema,
  type EnrollSrsCardsInput,
  ProblemDetailsSchema,
  flattenCardFacets,
} from '@qrim/shared';
import { createApp } from '../../app';
import type { Database } from '../../db/client';
import { createLogger } from '../../lib/logger';
import type { QrimAuth } from '../identity';
import type { SrsService } from '../srs';
import { DEFAULT_CAPABILITIES } from '../system';
import type { DecksRepository } from './repository';
import type { DeckCardRow, DeckFacetRow, DeckRow, SmartTagRow } from './schema';
import { createDecksService } from './service';

function makeFakeDecksRepo(): DecksRepository {
  const deckStore = new Map<string, DeckRow>();
  const cardStore = new Map<string, DeckCardRow>();
  const facetStore = new Map<string, DeckFacetRow[]>();
  const tagStore = new Map<string, SmartTagRow>();
  const now = new Date('2026-12-19T08:00:00.000Z');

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
      const cards = Array.from(cardStore.values()).filter(
        (c) => c.deckId === deckId && !c.deletedAt,
      );
      const counts = new Map<string, DeckFacetRow>();
      for (const c of cards) {
        for (const { key, value } of flattenCardFacets(c.facets as CardFacets)) {
          const composite = `${key}\0${value}`;
          const existing = counts.get(composite);
          if (existing) {
            existing.cardCount++;
          } else {
            counts.set(composite, { deckId, facetKey: key, facetValue: value, cardCount: 1 });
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

function makeTestApp() {
  const enrolledKeys = new Set<string>();
  const srsService = {
    async enrollTarget(userId: string, input: EnrollSrsCardsInput) {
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

  const decksService = createDecksService({
    db: makeFakeDb(),
    repo: makeFakeDecksRepo(),
    srsService,
  });

  const mockAuth = {
    api: {
      async getSession({ headers }: { headers: Headers }) {
        const token = headers.get('x-test-user');
        if (!token) return null;
        return {
          user: { id: token, email: `${token}@qrim.test`, name: token },
          session: { id: `sess-${token}`, expiresAt: new Date('2026-12-31T00:00:00.000Z') },
        };
      },
    },
    async handler() {
      return new Response('ok');
    },
  } as unknown as QrimAuth;

  return {
    app: createApp({
      corsOrigin: 'http://localhost:3000',
      logger: createLogger('test'),
      capabilities: DEFAULT_CAPABILITIES,
      auth: mockAuth,
      decksService,
    }),
    enrolledKeys,
  };
}

describe('Decks HTTP routes', () => {
  test('POST /v1/decks/{id}/enroll enforces auth/ownership and idempotently enrolls cards', async () => {
    const { app, enrolledKeys } = makeTestApp();

    const unauth = await app.request('/v1/decks/01950000-0000-7000-8000-000000000000/enroll', {
      method: 'POST',
    });
    expect(unauth.status).toBe(401);

    // Create deck
    const createRes = await app.request('/v1/decks', {
      method: 'POST',
      headers: { 'x-test-user': 'user-1', 'content-type': 'application/json' },
      body: JSON.stringify({ languageCode: 'fr', title: 'French A1' }),
    });
    expect(createRes.status).toBe(201);
    const deck = DeckDetailSchema.parse(await createRes.json());

    // Add card with enrollSrs: false
    const cardRes = await app.request(`/v1/decks/${deck.id}/cards`, {
      method: 'POST',
      headers: { 'x-test-user': 'user-1', 'content-type': 'application/json' },
      body: JSON.stringify({ front: 'bonjour', back: 'hello', enrollSrs: false }),
    });
    expect(cardRes.status).toBe(201);
    DeckCardSchema.parse(await cardRes.json());
    expect(enrolledKeys.size).toBe(0);

    // Non-owner cannot enroll
    const forbiddenRes = await app.request(`/v1/decks/${deck.id}/enroll`, {
      method: 'POST',
      headers: { 'x-test-user': 'user-2', 'content-type': 'application/json' },
      body: JSON.stringify({}),
    });
    expect(forbiddenRes.status).toBe(403);
    ProblemDetailsSchema.parse(await forbiddenRes.json());

    // Owner enrolls (empty JSON body)
    const enrollRes = await app.request(`/v1/decks/${deck.id}/enroll`, {
      method: 'POST',
      headers: { 'x-test-user': 'user-1', 'content-type': 'application/json' },
      body: JSON.stringify({}),
    });
    expect(enrollRes.status).toBe(200);
    expect(EnrollDeckResponseSchema.parse(await enrollRes.json())).toEqual({
      deckId: deck.id,
      totalDeckCards: 1,
      createdSrsCardsCount: 2,
    });

    // Repeat call is idempotent
    const repeatRes = await app.request(`/v1/decks/${deck.id}/enroll`, {
      method: 'POST',
      headers: { 'x-test-user': 'user-1' },
    });
    expect(repeatRes.status).toBe(200);
    expect(EnrollDeckResponseSchema.parse(await repeatRes.json())).toEqual({
      deckId: deck.id,
      totalDeckCards: 1,
      createdSrsCardsCount: 0,
    });
  });

  test('POST /v1/decks/import/csv imports CSV, expands variants, and validates rows', async () => {
    const { app } = makeTestApp();

    // 401 unauthenticated
    const unauth = await app.request('/v1/decks/import/csv', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        title: 'CSV Deck',
        languageCode: 'fr',
        csv: 'front,back\nchat,cat',
      }),
    });
    expect(unauth.status).toBe(401);

    // 422 on malformed CSV (missing front/back)
    const malformed = await app.request('/v1/decks/import/csv', {
      method: 'POST',
      headers: { 'x-test-user': 'user-1', 'content-type': 'application/json' },
      body: JSON.stringify({
        title: 'CSV Deck',
        languageCode: 'fr',
        csv: 'front,back\n,missing front',
      }),
    });
    expect(malformed.status).toBe(422);
    const malformedProblem = ProblemDetailsSchema.parse(await malformed.json());
    expect(malformedProblem.code).toBe('INVALID_CSV');
    expect((malformedProblem.details as { row: number }).row).toBe(2);

    // 201 valid import with variant expansion
    const validCsv = [
      'front,back,tags,accepted_answers',
      'mang[er/ez],to eat,pos:verb;cefr:A1,manger;mangez;to eat',
      'eau,water,pos:noun;topic:food/drink,eau;water',
    ].join('\n');

    const importRes = await app.request('/v1/decks/import/csv', {
      method: 'POST',
      headers: { 'x-test-user': 'user-1', 'content-type': 'application/json' },
      body: JSON.stringify({
        title: 'Imported French',
        languageCode: 'fr',
        csv: validCsv,
        expandVariants: true,
      }),
    });
    expect(importRes.status).toBe(201);
    const summary = CsvImportResponseSchema.parse(await importRes.json());
    expect(summary.deck.title).toBe('Imported French');
    expect(summary.importedCount).toBe(2);
    expect(summary.expandedVariantsCount).toBe(3);
  });

  test('GET /v1/decks/{id}/export supports json, markdown, csv and lossless round-trip', async () => {
    const { app } = makeTestApp();

    // Import a deck to export
    const csvContent = [
      'front,back,tags,accepted_answers',
      'pomme,apple,pos:noun;cefr:A1;topic:food/fruit,pomme;apple',
      'pain,bread,pos:noun;cefr:A1,pain;bread',
    ].join('\n');

    const importRes = await app.request('/v1/decks/import/csv', {
      method: 'POST',
      headers: { 'x-test-user': 'user-1', 'content-type': 'application/json' },
      body: JSON.stringify({
        title: 'Food Deck',
        languageCode: 'fr',
        csv: csvContent,
        expandVariants: false,
      }),
    });
    expect(importRes.status).toBe(201);
    const { deck } = CsvImportResponseSchema.parse(await importRes.json());

    // 401 unauth export
    const unauthExport = await app.request(`/v1/decks/${deck.id}/export?format=json`);
    expect(unauthExport.status).toBe(401);

    // 403 non-owner export on private deck
    const forbiddenExport = await app.request(`/v1/decks/${deck.id}/export?format=json`, {
      headers: { 'x-test-user': 'user-2' },
    });
    expect(forbiddenExport.status).toBe(403);

    // 200 owner export JSON
    const jsonExport = await app.request(`/v1/decks/${deck.id}/export?format=json`, {
      headers: { 'x-test-user': 'user-1' },
    });
    expect(jsonExport.status).toBe(200);
    const bundle = DeckExportBundleSchema.parse(await jsonExport.json());
    expect(bundle.deck.id).toBe(deck.id);
    expect(bundle.cards).toHaveLength(2);

    // 200 owner export Markdown
    const mdExport = await app.request(`/v1/decks/${deck.id}/export?format=markdown`, {
      headers: { 'x-test-user': 'user-1' },
    });
    expect(mdExport.status).toBe(200);
    expect(mdExport.headers.get('content-type')).toContain('text/markdown');
    const mdText = await mdExport.text();
    expect(mdText).toContain('title: Food Deck');
    expect(mdText).toContain('| pomme | apple |');

    // 200 owner export CSV and lossless re-import
    const csvExport = await app.request(`/v1/decks/${deck.id}/export?format=csv`, {
      headers: { 'x-test-user': 'user-1' },
    });
    expect(csvExport.status).toBe(200);
    expect(csvExport.headers.get('content-type')).toContain('text/csv');
    const exportedCsv = await csvExport.text();

    const reimportRes = await app.request('/v1/decks/import/csv', {
      method: 'POST',
      headers: { 'x-test-user': 'user-1', 'content-type': 'application/json' },
      body: JSON.stringify({
        title: 'Reimported Deck',
        languageCode: 'fr',
        csv: exportedCsv,
        expandVariants: false,
      }),
    });
    expect(reimportRes.status).toBe(201);
    const reimported = CsvImportResponseSchema.parse(await reimportRes.json());
    expect(reimported.importedCount).toBe(2);
  });
});
