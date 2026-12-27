import { describe, expect, test } from 'bun:test';
import {
  LoadoutDueResponseSchema,
  LoadoutPageSchema,
  LoadoutSchema,
  ProblemDetailsSchema,
  createId,
} from '@qrim/shared';
import { createApp } from '../../app';
import { createLogger } from '../../lib/logger';
import type { DecksService } from '../decks';
import type { QrimAuth } from '../identity';
import type { SrsService } from '../srs';
import { DEFAULT_CAPABILITIES } from '../system';
import type { LoadoutsRepository } from './repository';
import type { LoadoutRow } from './schema';
import { createLoadoutsService } from './service';

function makeTestApp() {
  const store = new Map<string, LoadoutRow>();
  const now = new Date('2026-12-18T09:00:00.000Z');
  const cardId = createId();
  const deckId = createId();

  const repo: LoadoutsRepository = {
    async listByUser(_db, userId, options) {
      return Array.from(store.values())
        .filter((r) => !r.deletedAt && r.userId === userId)
        .slice(0, options.limit + 1);
    },
    async listAllByUser(_db, userId) {
      return Array.from(store.values()).filter((r) => !r.deletedAt && r.userId === userId);
    },
    async findById(_db, id) {
      const row = store.get(id);
      return row && !row.deletedAt ? row : null;
    },
    async findByUserAndSlug(_db, userId, slug) {
      return (
        Array.from(store.values()).find(
          (r) => !r.deletedAt && r.userId === userId && r.slug === slug,
        ) ?? null
      );
    },
    async create(_db, row) {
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
        updatedAt: now,
      };
      store.set(id, updated);
      return updated;
    },
    async softDelete(_db, id) {
      const existing = store.get(id);
      if (!existing || existing.deletedAt) return false;
      existing.deletedAt = now;
      return true;
    },
  };

  const fakeDb = {
    async transaction<T>(fn: (tx: unknown) => Promise<T>): Promise<T> {
      return fn({});
    },
  } as unknown as Parameters<typeof createLoadoutsService>[0]['db'];

  const srsService = {
    async listDueCards(userId: string) {
      return {
        items: [
          {
            id: cardId,
            userId,
            deckId,
            targetItemType: 'deck_card' as const,
            targetItemId: createId(),
            targetRevision: null,
            senseId: null,
            lexemeId: null,
            siblingGroupKey: null,
            skillTemplate: 'receptive_recall' as const,
            direction: 'l2_to_l1' as const,
            state: 'new' as const,
            stability: 0,
            difficulty: 0,
            reps: 0,
            lapses: 0,
            scheduledDays: 0,
            learningStep: 0,
            dueAt: now.toISOString(),
            lastReviewAt: null,
            buriedUntil: null,
            suspended: false,
            schedulerId: 'fsrs-6' as const,
            paramsHash: 'fsrs6-default',
            desiredRetention: 0.9,
            createdAt: now.toISOString(),
            updatedAt: now.toISOString(),
          },
        ],
        nextCursor: null,
      };
    },
    async previewCard(_card: unknown, asOf = now) {
      const iso = asOf.toISOString();
      return {
        again: { state: 'learning', scheduledDays: 0, dueAt: iso, stability: 0.4, difficulty: 7 },
        hard: { state: 'learning', scheduledDays: 0, dueAt: iso, stability: 1.2, difficulty: 6 },
        good: { state: 'review', scheduledDays: 1, dueAt: iso, stability: 3.1, difficulty: 5 },
        easy: { state: 'review', scheduledDays: 4, dueAt: iso, stability: 5.8, difficulty: 4 },
      };
    },
  } as unknown as SrsService;

  const decksService = {
    async listDecks() {
      return { items: [], nextCursor: null };
    },
    async listDeckCards() {
      return { items: [], nextCursor: null };
    },
    async listSmartTags() {
      return [];
    },
    async getDeckCardsContentByIds(_userId: string, cardIds: string[]) {
      return new Map(
        cardIds.map((id) => [
          id,
          {
            front: 'bonjour',
            back: 'hello',
            acceptedAnswers: ['bonjour'],
            languageCode: 'fr',
            facets: { topics: [], grammar: [], userTags: [] },
          },
        ]),
      );
    },
  } as unknown as DecksService;

  const loadoutsService = createLoadoutsService({
    db: fakeDb,
    repo,
    srsService,
    decksService,
    now: () => now,
    async writeOutbox() {
      return createId();
    },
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
      loadoutsService,
    }),
    deckId,
  };
}

describe('Loadouts HTTP routes', () => {
  test('rejects unauthenticated requests with 401 RFC 9457 Problem Details', async () => {
    const { app } = makeTestApp();
    const res = await app.request('/v1/loadouts/today');
    expect(res.status).toBe(401);
    expect(res.headers.get('content-type')).toContain('application/problem+json');
    const problem = ProblemDetailsSchema.parse(await res.json());
    expect(problem.code).toBe('UNAUTHORIZED');
  });

  test('serves Today auto-loadout, CRUD, and due card assembly', async () => {
    const { app, deckId } = makeTestApp();

    // 1. Built-in Today loadout + due queue
    const todayRes = await app.request('/v1/loadouts/today', {
      headers: { 'x-test-user': 'user-1' },
    });
    expect(todayRes.status).toBe(200);
    const today = LoadoutSchema.parse(await todayRes.json());
    expect(today.id).toBe('today');
    expect(today.isBuiltin).toBe(true);

    const todayDueRes = await app.request('/v1/loadouts/today/due', {
      headers: { 'x-test-user': 'user-1' },
    });
    expect(todayDueRes.status).toBe(200);
    const todayDue = LoadoutDueResponseSchema.parse(await todayDueRes.json());
    expect(todayDue.counts.total).toBe(1);

    // 2. Create custom loadout
    const createRes = await app.request('/v1/loadouts', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-test-user': 'user-1',
      },
      body: JSON.stringify({
        slug: 'daily-french',
        name: 'Daily French',
        isPinned: true,
        sources: { deckIds: [deckId] },
        session: { modes: ['receptive_recall'], maxNew: 10, maxReviews: 40 },
      }),
    });
    expect(createRes.status).toBe(201);
    const created = LoadoutSchema.parse(await createRes.json());
    expect(created.slug).toBe('daily-french');

    // 3. List, get by slug, patch, due, delete
    const listRes = await app.request('/v1/loadouts', {
      headers: { 'x-test-user': 'user-1' },
    });
    expect(listRes.status).toBe(200);
    const page = LoadoutPageSchema.parse(await listRes.json());
    expect(page.items).toHaveLength(1);

    const patchRes = await app.request(`/v1/loadouts/${created.id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'x-test-user': 'user-1',
      },
      body: JSON.stringify({ name: 'Daily French Updated' }),
    });
    expect(patchRes.status).toBe(200);
    const patched = LoadoutSchema.parse(await patchRes.json());
    expect(patched.name).toBe('Daily French Updated');

    const dueRes = await app.request(`/v1/loadouts/${created.id}/due`, {
      headers: { 'x-test-user': 'user-1' },
    });
    expect(dueRes.status).toBe(200);
    const due = LoadoutDueResponseSchema.parse(await dueRes.json());
    expect(due.counts.total).toBe(1);

    const delRes = await app.request(`/v1/loadouts/${created.id}`, {
      method: 'DELETE',
      headers: { 'x-test-user': 'user-1' },
    });
    expect(delRes.status).toBe(204);
  });
});
