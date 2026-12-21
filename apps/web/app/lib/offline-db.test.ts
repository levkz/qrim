import 'fake-indexeddb/auto';
import type { LoadoutDueCard } from '@qrim/shared';
import { afterEach, describe, expect, it } from 'vitest';
import {
  type PendingReviewRecord,
  QRIM_OFFLINE_DB_NAME,
  countPendingReviews,
  deleteActiveCard,
  deletePendingReviews,
  enqueuePendingReview,
  getActiveCardsByLoadout,
  listPendingReviews,
  openQrimOfflineDb,
  replaceActiveCardsForLoadout,
  toSubmitReviewItem,
  upsertActiveCard,
} from './offline-db';

function makeDueCard(id: string, front: string, back: string): LoadoutDueCard {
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
    skillTemplate: 'receptive_recall',
    direction: 'l2_to_l1',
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
        pos: 'interjection',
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
  };
}

describe('openQrimOfflineDb', () => {
  afterEach(async () => {
    await new Promise<void>((resolve, reject) => {
      const request = indexedDB.deleteDatabase(QRIM_OFFLINE_DB_NAME);
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
      request.onblocked = () => resolve();
    });
  });

  it('initializes active_cards and pending_reviews stores with expected indexes', async () => {
    const db = await openQrimOfflineDb();
    try {
      expect(db.objectStoreNames.contains('active_cards')).toBe(true);
      expect(db.objectStoreNames.contains('pending_reviews')).toBe(true);

      const tx = db.transaction(['active_cards', 'pending_reviews'], 'readonly');
      expect(tx.objectStore('active_cards').indexNames.contains('by-loadout')).toBe(true);
      expect(tx.objectStore('pending_reviews').indexNames.contains('by-created-at')).toBe(true);
      await tx.done;
    } finally {
      db.close();
    }
  });

  it('stores, orders, updates, and deletes hydrated active cards by loadout index', async () => {
    const card1 = makeDueCard('01941234-0000-7000-8000-000000000011', 'bonjour', 'hello');
    const card2 = makeDueCard('01941234-0000-7000-8000-000000000012', 'merci', 'thanks');
    const card3 = makeDueCard('01941234-0000-7000-8000-000000000013', 'manger', 'to eat');

    await replaceActiveCardsForLoadout('today', [card2, card1], '2026-12-20T08:55:00.000Z');
    await replaceActiveCardsForLoadout('french-verbs', [card3], '2026-12-20T08:56:00.000Z');

    const todayCards = await getActiveCardsByLoadout('today');
    expect(todayCards.map((entry) => entry.cardId)).toEqual([card2.id, card1.id]);
    expect(todayCards[0]?.card.content.front).toBe('merci');

    await upsertActiveCard('today', { ...card2, state: 'learning' }, 2);
    const reordered = await getActiveCardsByLoadout('today');
    expect(reordered.map((entry) => entry.cardId)).toEqual([card1.id, card2.id]);
    expect(reordered[1]?.card.state).toBe('learning');

    await deleteActiveCard(card1.id);
    const remaining = await getActiveCardsByLoadout('today');
    expect(remaining.map((entry) => entry.cardId)).toEqual([card2.id]);
  });

  it('queues, converts, and deletes full pending review payloads in creation order', async () => {
    const review1: PendingReviewRecord = {
      reviewId: '01941234-0000-7000-8000-000000000101',
      cardId: '01941234-0000-7000-8000-000000000011',
      loadoutId: 'today',
      rating: 3,
      reviewTime: '2026-12-20T09:01:00.000Z',
      reviewType: 'scheduled',
      durationMs: 1200,
      answerGiven: 'hello',
      correct: true,
      hintUsed: false,
      clientId: 'qrim-web',
      createdAt: '2026-12-20T09:01:00.000Z',
    };
    const review2: PendingReviewRecord = {
      reviewId: '01941234-0000-7000-8000-000000000102',
      cardId: '01941234-0000-7000-8000-000000000012',
      loadoutId: 'today',
      rating: 4,
      reviewTime: '2026-12-20T09:02:00.000Z',
      reviewType: 'scheduled',
      durationMs: 900,
      hintUsed: false,
      createdAt: '2026-12-20T09:02:00.000Z',
    };

    await enqueuePendingReview(review2);
    await enqueuePendingReview(review1);

    expect(await countPendingReviews()).toBe(2);
    const queued = await listPendingReviews();
    expect(queued.map((r) => r.reviewId)).toEqual([review1.reviewId, review2.reviewId]);

    expect(toSubmitReviewItem(review1)).toEqual({
      reviewId: review1.reviewId,
      cardId: review1.cardId,
      rating: 3,
      reviewTime: review1.reviewTime,
      reviewType: 'scheduled',
      durationMs: 1200,
      answerGiven: 'hello',
      correct: true,
      hintUsed: false,
      clientId: 'qrim-web',
    });

    await deletePendingReviews([review1.reviewId]);
    const remaining = await listPendingReviews();
    expect(remaining).toHaveLength(1);
    expect(remaining[0]?.reviewId).toBe(review2.reviewId);
  });
});
