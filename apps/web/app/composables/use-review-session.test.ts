import 'fake-indexeddb/auto';
import type {
  Loadout,
  LoadoutDueCard,
  LoadoutDueResponse,
  ReviewBatchResponse,
  ReviewLogEntry,
  SubmitReviewBatchInput,
} from '@qrim/shared';
import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp, defineComponent, ref } from 'vue';
import type { QrimApiClient } from '~/lib/api';
import {
  QRIM_OFFLINE_DB_NAME,
  getActiveCardsByLoadout,
  listPendingReviews,
} from '~/lib/offline-db';
import { queryKeys } from '~/queries/keys';
import { resetReviewQueueState, useReviewQueue } from './use-review-queue';
import { useReviewSession } from './use-review-session';

const mockGet = vi.fn();
const mockPost = vi.fn();

const mockClient = {
  GET: mockGet,
  POST: mockPost,
} as unknown as QrimApiClient;

vi.mock('~/lib/api', () => ({
  useApiClient: () => mockClient,
}));

const UUIDV7_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function makeLoadout(id: string): Loadout {
  return {
    id,
    userId: 'user-1',
    slug: id,
    name: 'Today',
    description: 'Due cards across active decks',
    isBuiltin: true,
    isPinned: true,
    isPublic: false,
    sources: { deckIds: [], smartTagIds: [], smartTagQueries: [] },
    filters: { includeFacets: [], excludeTags: [] },
    session: {
      modes: [],
      directions: [],
      interleaveContrasts: false,
      includeNew: true,
      maxNew: 20,
      maxReviews: 100,
      desiredRetention: 0.9,
    },
    createdAt: '2026-12-20T08:00:00.000Z',
    updatedAt: '2026-12-20T08:00:00.000Z',
  };
}

function makeDueCard(
  id: string,
  front: string,
  back: string,
  overrides: Partial<LoadoutDueCard> = {},
): LoadoutDueCard {
  const previewItem = {
    state: 'learning' as const,
    scheduledDays: 0,
    dueAt: '2026-12-20T09:10:00.000Z',
    stability: 1,
    difficulty: 5,
  };
  return {
    id,
    userId: 'user-1',
    deckId: '01941234-0000-7000-8000-000000000001',
    targetItemType: 'deck_card',
    targetItemId: id,
    targetRevision: null,
    senseId: null,
    lexemeId: null,
    siblingGroupKey: null,
    skillTemplate: 'productive_typed',
    direction: 'l1_to_l2',
    state: 'new',
    stability: 0,
    difficulty: 0,
    reps: 0,
    lapses: 0,
    scheduledDays: 0,
    learningStep: 0,
    dueAt: '2026-12-20T09:00:00.000Z',
    lastReviewAt: null,
    buriedUntil: null,
    suspended: false,
    schedulerId: 'fsrs-6',
    paramsHash: '0123456789abcdef',
    desiredRetention: 0.9,
    createdAt: '2026-12-20T08:55:00.000Z',
    updatedAt: '2026-12-20T08:55:00.000Z',
    content: {
      front,
      back,
      acceptedAnswers: [back],
      languageCode: 'fr',
      facets: {
        pos: 'verb',
        cefr: 'A1',
        topics: [],
        grammar: [],
        userTags: [],
      },
    },
    preview: {
      again: previewItem,
      hard: previewItem,
      good: previewItem,
      easy: { ...previewItem, state: 'review', scheduledDays: 4 },
    },
    ...overrides,
  };
}

function makeBatchResponse(body: SubmitReviewBatchInput): ReviewBatchResponse {
  const results = body.reviews.map((item) => {
    const entry: ReviewLogEntry = {
      reviewId: item.reviewId,
      userId: 'user-1',
      cardId: item.cardId,
      targetItemType: 'deck_card',
      targetItemId: item.cardId,
      targetRevision: null,
      reviewTime: item.reviewTime,
      dayCutoffOffsetMins: 240,
      timezone: 'UTC',
      rating: item.rating,
      stateBefore: 'new',
      stateAfter: 'review',
      reviewType: item.reviewType,
      elapsedSeconds: 0,
      scheduledIntervalDays: 4,
      dBefore: 0,
      sBefore: 0,
      dAfter: 5,
      sAfter: 4,
      schedulerId: 'fsrs-6',
      paramsHash: '0123456789abcdef',
      skillTemplate: 'productive_typed',
      direction: 'l1_to_l2',
      durationMs: item.durationMs,
      answerGiven: item.answerGiven ?? null,
      correct: item.correct ?? null,
      hintUsed: item.hintUsed,
      clientId: item.clientId ?? null,
      createdAt: item.reviewTime,
    };
    return {
      reviewId: item.reviewId,
      cardId: item.cardId,
      status: 'applied' as const,
      review: entry,
    };
  });

  return {
    results,
    updatedCards: [],
    buriedSiblingIds: [],
    appliedCount: results.length,
    deduplicatedCount: 0,
  };
}

async function deleteOfflineDatabase(): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    const request = indexedDB.deleteDatabase(QRIM_OFFLINE_DB_NAME);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
    request.onblocked = () => resolve();
  });
}

function mountWithQueryClient<T>(factory: () => T): {
  result: T;
  queryClient: QueryClient;
  unmount: () => void;
} {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
    },
  });
  let result: T | undefined;
  const Root = defineComponent({
    setup() {
      result = factory();
      return () => null;
    },
  });
  const container = document.createElement('div');
  const app = createApp(Root);
  app.use(VueQueryPlugin, { queryClient });
  app.mount(container);

  if (result === undefined) {
    throw new Error('Failed to mount test composable');
  }

  return {
    result,
    queryClient,
    unmount: () => app.unmount(),
  };
}

describe('useReviewQueue & useReviewSession', () => {
  const cleanups: Array<() => void> = [];

  beforeEach(() => {
    mockGet.mockReset();
    mockPost.mockReset();
    resetReviewQueueState();
  });

  afterEach(async () => {
    while (cleanups.length > 0) {
      cleanups.pop()?.();
    }
    resetReviewQueueState();
    await deleteOfflineDatabase();
  });

  it('prefetches due cards into IndexedDB and falls back to offline cache on reload failure', async () => {
    const cardA = makeDueCard('01941234-0000-7000-8000-000000000011', 'hello', 'bonjour');
    const cardB = makeDueCard('01941234-0000-7000-8000-000000000012', 'thanks', 'merci');
    const dueResponse: LoadoutDueResponse = {
      loadout: makeLoadout('today'),
      cards: [cardB, cardA],
      counts: { total: 2, newCount: 2, reviewCount: 0 },
    };

    mockGet.mockResolvedValueOnce({
      data: dueResponse,
      response: new Response(null, { status: 200 }),
    });

    const first = mountWithQueryClient(() =>
      useReviewSession('today', { now: () => new Date('2026-12-20T09:00:00.000Z') }),
    );
    cleanups.push(first.unmount);

    await vi.waitFor(() => {
      expect(first.result.state.value.status).toBe('active');
    });

    expect(first.result.source.value).toBe('network');
    expect(first.result.currentCard.value?.id).toBe(cardB.id);
    expect(first.result.remainingCount.value).toBe(2);
    expect(first.result.completedCount.value).toBe(0);

    const cached = await getActiveCardsByLoadout('today');
    expect(cached.map((entry) => entry.cardId)).toEqual([cardB.id, cardA.id]);
    first.unmount();

    // Simulate offline reload: network rejects, session hydrates from cached active_cards.
    mockGet.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    const offline = mountWithQueryClient(() =>
      useReviewSession('today', { now: () => new Date('2026-12-20T09:05:00.000Z') }),
    );
    cleanups.push(offline.unmount);

    await vi.waitFor(() => {
      expect(offline.result.state.value.status).toBe('active');
    });

    expect(offline.result.source.value).toBe('offline-cache');
    expect(offline.result.currentCard.value?.id).toBe(cardB.id);
    expect(offline.result.remainingCount.value).toBe(2);
    offline.unmount();

    // Uncached loadout while offline surfaces explicit error state.
    mockGet.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    const uncached = mountWithQueryClient(() => useReviewSession('unknown-loadout'));
    cleanups.push(uncached.unmount);

    await vi.waitFor(() => {
      expect(uncached.result.state.value.status).toBe('error');
    });
    expect(uncached.result.state.value).toEqual({
      status: 'error',
      message: 'Failed to fetch',
    });
  });

  it('re-queues Again cards at the session tail with updated FSRS-6 state until graduation', async () => {
    const cardA = makeDueCard('01941234-0000-7000-8000-000000000021', 'to eat', 'manger');
    const cardB = makeDueCard('01941234-0000-7000-8000-000000000022', 'to drink', 'boire');
    let clockMs = Date.parse('2026-12-20T09:00:00.000Z');

    mockGet.mockResolvedValueOnce({
      data: {
        loadout: makeLoadout('today'),
        cards: [cardA, cardB],
        counts: { total: 2, newCount: 2, reviewCount: 0 },
      } satisfies LoadoutDueResponse,
      response: new Response(null, { status: 200 }),
    });
    mockPost.mockImplementation(async (_path: string, opts: { body: SubmitReviewBatchInput }) => ({
      data: makeBatchResponse(opts.body),
      response: new Response(null, { status: 200 }),
    }));

    const mounted = mountWithQueryClient(() =>
      useReviewSession('today', { now: () => new Date(clockMs) }),
    );
    cleanups.push(mounted.unmount);

    await vi.waitFor(() => {
      expect(mounted.result.state.value.status).toBe('active');
    });

    // Grade cardA with Again (1): learning step (< 1 day), re-queued at tail behind cardB.
    const againOutcome = await mounted.result.submitGrade({
      rating: 1,
      durationMs: 1800,
      answerGiven: 'mange',
      correct: false,
      hintUsed: true,
    });
    expect(againOutcome.requeued).toBe(true);
    expect(againOutcome.scheduledDays).toBe(0);
    expect(againOutcome.nextState).toBe('learning');
    expect(againOutcome.reviewId).toMatch(UUIDV7_PATTERN);
    expect(mounted.result.currentCard.value?.id).toBe(cardB.id);
    expect(mounted.result.remainingCount.value).toBe(2);
    expect(mounted.result.completedCount.value).toBe(0);

    // IndexedDB active_cards reflects the re-queued order and updated FSRS-6 state.
    const cachedAfterAgain = await getActiveCardsByLoadout('today');
    expect(cachedAfterAgain.map((entry) => entry.cardId)).toEqual([cardB.id, cardA.id]);
    expect(cachedAfterAgain[1]?.card.state).toBe('learning');
    expect(cachedAfterAgain[1]?.card.reps).toBe(1);

    // Graduate cardB immediately with Easy (4) (>= 1 day).
    clockMs += 5_000;
    const easyB = await mounted.result.submitGrade({
      rating: 4,
      durationMs: 900,
      answerGiven: 'boire',
      correct: true,
    });
    expect(easyB.requeued).toBe(false);
    expect(easyB.scheduledDays).toBeGreaterThanOrEqual(1);
    expect(easyB.nextState).toBe('review');
    expect(mounted.result.currentCard.value?.id).toBe(cardA.id);
    expect(mounted.result.currentCard.value?.state).toBe('learning');
    expect(mounted.result.remainingCount.value).toBe(1);
    expect(mounted.result.completedCount.value).toBe(1);

    // Advance clock through learning steps until cardA graduates with Good (3).
    clockMs += 60_000;
    const step1 = await mounted.result.submitGrade({ rating: 3, durationMs: 1100 });
    expect(step1.requeued).toBe(true);
    expect(step1.scheduledDays).toBe(0);
    expect(step1.nextState).toBe('learning');
    expect(mounted.result.completedCount.value).toBe(1);

    clockMs += 10 * 60_000;
    const graduated = await mounted.result.submitGrade({
      rating: 3,
      durationMs: 950,
      answerGiven: 'manger',
      correct: true,
    });
    expect(graduated.requeued).toBe(false);
    expect(graduated.scheduledDays).toBeGreaterThanOrEqual(1);
    expect(graduated.nextState).toBe('review');
    expect(mounted.result.completedCount.value).toBe(2);
    expect(mounted.result.remainingCount.value).toBe(0);
    expect(mounted.result.state.value.status).toBe('completed');

    // Session completion deletes graduated cards from active_cards and auto-flushes reviews.
    expect(await getActiveCardsByLoadout('today')).toHaveLength(0);
    await vi.waitFor(() => {
      expect(mockPost).toHaveBeenCalledTimes(1);
    });
    expect(await listPendingReviews()).toHaveLength(0);
  });

  it('auto-flushes every 5 queued reviews, deletes confirmed IDs, and invalidates query keys', async () => {
    const cards = Array.from({ length: 5 }, (_, idx) =>
      makeDueCard(`01941234-0000-7000-8000-00000000003${idx}`, `en-${idx}`, `fr-${idx}`),
    );
    mockGet.mockResolvedValueOnce({
      data: {
        loadout: makeLoadout('today'),
        cards,
        counts: { total: 5, newCount: 5, reviewCount: 0 },
      } satisfies LoadoutDueResponse,
      response: new Response(null, { status: 200 }),
    });
    mockPost.mockImplementation(async (_path: string, opts: { body: SubmitReviewBatchInput }) => ({
      data: makeBatchResponse(opts.body),
      response: new Response(null, { status: 200 }),
    }));

    const mounted = mountWithQueryClient(() =>
      useReviewSession('today', { now: () => new Date('2026-12-20T09:00:00.000Z') }),
    );
    cleanups.push(mounted.unmount);

    const invalidateSpy = vi.spyOn(mounted.queryClient, 'invalidateQueries');

    await vi.waitFor(() => {
      expect(mounted.result.state.value.status).toBe('active');
    });

    // First 4 reviews stay queued locally without flushing.
    for (let i = 0; i < 4; i++) {
      await mounted.result.submitGrade({ rating: 4, durationMs: 500 + i });
    }
    expect(mockPost).not.toHaveBeenCalled();
    expect(mounted.result.syncState.value).toEqual({ status: 'idle', pendingCount: 4 });
    expect(await listPendingReviews()).toHaveLength(4);

    // 5th review triggers batch flush, clears pending_reviews, and invalidates keys.
    await mounted.result.submitGrade({ rating: 4, durationMs: 600 });

    await vi.waitFor(() => {
      expect(mockPost).toHaveBeenCalledTimes(1);
      expect(mounted.result.syncState.value).toEqual({ status: 'idle', pendingCount: 0 });
    });

    const sentBody = mockPost.mock.calls[0]?.[1]?.body as SubmitReviewBatchInput;
    expect(sentBody.reviews).toHaveLength(5);
    expect(sentBody.reviews.every((r) => UUIDV7_PATTERN.test(r.reviewId))).toBe(true);
    expect(await listPendingReviews()).toHaveLength(0);

    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: queryKeys.loadouts.all });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: queryKeys.reviews.all });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: queryKeys.decks.lists() });
  });

  it('retains pending reviews on failed flush and succeeds idempotently on retry with identical reviewIds', async () => {
    const mounted = mountWithQueryClient(() => useReviewQueue());
    cleanups.push(mounted.unmount);
    const queue = mounted.result;
    const invalidateSpy = vi.spyOn(mounted.queryClient, 'invalidateQueries');
    const r1 = {
      reviewId: '01941234-0000-7000-8000-000000000201',
      cardId: '01941234-0000-7000-8000-000000000011',
      loadoutId: 'today',
      rating: 3 as const,
      reviewTime: '2026-12-20T09:01:00.000Z',
      reviewType: 'scheduled' as const,
      durationMs: 1200,
      answerGiven: 'bonjour',
      correct: true,
      hintUsed: false,
      clientId: 'qrim-web',
      createdAt: '2026-12-20T09:01:00.000Z',
    };
    const r2 = {
      reviewId: '01941234-0000-7000-8000-000000000202',
      cardId: '01941234-0000-7000-8000-000000000012',
      loadoutId: 'today',
      rating: 1 as const,
      reviewTime: '2026-12-20T09:02:00.000Z',
      reviewType: 'scheduled' as const,
      durationMs: 2400,
      hintUsed: true,
      clientId: 'qrim-web',
      createdAt: '2026-12-20T09:02:00.000Z',
    };

    await queue.enqueueReview(r1);
    await queue.enqueueReview(r2);

    // First flush fails: rows stay intact and syncState enters error.
    mockPost.mockRejectedValueOnce(new Error('Network unavailable'));
    const failedResult = await queue.flushNow();
    expect(failedResult).toEqual({
      status: 'error',
      flushedCount: 0,
      pendingCount: 2,
      message: 'Network unavailable',
    });
    expect(queue.syncState.value).toEqual({
      status: 'error',
      pendingCount: 2,
      message: 'Network unavailable',
    });
    expect((await listPendingReviews()).map((r) => r.reviewId)).toEqual([r1.reviewId, r2.reviewId]);
    expect(invalidateSpy).not.toHaveBeenCalled();

    // Retry via window "online" event sends exact same reviewIds and clears queue.
    mockPost.mockImplementationOnce(
      async (_path: string, opts: { body: SubmitReviewBatchInput }) => ({
        data: {
          ...makeBatchResponse(opts.body),
          results: makeBatchResponse(opts.body).results.map((item, idx) => ({
            ...item,
            status: idx === 0 ? ('deduplicated' as const) : ('applied' as const),
          })),
        },
        response: new Response(null, { status: 200 }),
      }),
    );

    window.dispatchEvent(new Event('online'));

    await vi.waitFor(() => {
      expect(mockPost).toHaveBeenCalledTimes(2);
      expect(queue.syncState.value).toEqual({ status: 'idle', pendingCount: 0 });
    });

    const firstAttemptIds = (
      mockPost.mock.calls[0]?.[1]?.body as SubmitReviewBatchInput
    ).reviews.map((r) => r.reviewId);
    const secondAttemptIds = (
      mockPost.mock.calls[1]?.[1]?.body as SubmitReviewBatchInput
    ).reviews.map((r) => r.reviewId);
    expect(secondAttemptIds).toEqual(firstAttemptIds);
    expect(secondAttemptIds).toEqual([r1.reviewId, r2.reviewId]);
    expect(await listPendingReviews()).toHaveLength(0);
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: queryKeys.loadouts.all });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: queryKeys.reviews.all });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: queryKeys.decks.lists() });
  });

  it('triggers flush on document visibilitychange/focus and supports reactive loadoutId switching', async () => {
    const loadoutId = ref('today');
    const cardA = makeDueCard('01941234-0000-7000-8000-000000000041', 'cat', 'chat');
    const cardB = makeDueCard('01941234-0000-7000-8000-000000000042', 'dog', 'chien');

    mockGet
      .mockResolvedValueOnce({
        data: {
          loadout: makeLoadout('today'),
          cards: [cardA],
          counts: { total: 1, newCount: 1, reviewCount: 0 },
        } satisfies LoadoutDueResponse,
        response: new Response(null, { status: 200 }),
      })
      .mockResolvedValueOnce({
        data: {
          loadout: makeLoadout('animals'),
          cards: [cardB],
          counts: { total: 1, newCount: 1, reviewCount: 0 },
        } satisfies LoadoutDueResponse,
        response: new Response(null, { status: 200 }),
      });

    mockPost.mockRejectedValueOnce(new Error('Offline'));
    mockPost.mockImplementation(async (_path: string, opts: { body: SubmitReviewBatchInput }) => ({
      data: makeBatchResponse(opts.body),
      response: new Response(null, { status: 200 }),
    }));

    const mounted = mountWithQueryClient(() =>
      useReviewSession(loadoutId, { now: () => new Date('2026-12-20T09:00:00.000Z') }),
    );
    cleanups.push(mounted.unmount);

    await vi.waitFor(() => {
      expect(mounted.result.currentCard.value?.id).toBe(cardA.id);
    });

    // Grade cardA with Again so it remains queued (does not trigger completion flush yet).
    await mounted.result.submitGrade({ rating: 1, durationMs: 700 });
    expect(await listPendingReviews()).toHaveLength(1);

    // Focus triggers flush (fails once), then visibilitychange retries and clears queue.
    window.dispatchEvent(new Event('focus'));
    await vi.waitFor(() => {
      expect(mockPost).toHaveBeenCalledTimes(1);
    });
    expect(mounted.result.syncState.value.status).toBe('error');

    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      get: () => 'visible',
    });
    document.dispatchEvent(new Event('visibilitychange'));
    await vi.waitFor(() => {
      expect(mockPost).toHaveBeenCalledTimes(2);
      expect(mounted.result.syncState.value).toEqual({ status: 'idle', pendingCount: 0 });
    });

    loadoutId.value = 'animals';
    await vi.waitFor(() => {
      expect(mounted.result.currentCard.value?.id).toBe(cardB.id);
    });
  });
});
