import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import {
  type OfflineActiveCard,
  type PendingReviewRecord,
  QRIM_OFFLINE_DB_NAME,
  openQrimOfflineDb,
} from './offline-db';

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

  it('stores and queries active cards by loadout index', async () => {
    const db = await openQrimOfflineDb();
    try {
      const cardA: OfflineActiveCard = {
        cardId: 'card-1',
        loadoutId: 'today',
        deckId: 'deck-fr-a1',
        dueAt: '2026-12-20T09:00:00.000Z',
        state: 'new',
        payload: { front: 'bonjour', back: 'hello' },
        cachedAt: '2026-12-20T08:55:00.000Z',
      };
      const cardB: OfflineActiveCard = {
        cardId: 'card-2',
        loadoutId: 'french-verbs',
        deckId: 'deck-fr-a1',
        dueAt: '2026-12-20T09:00:00.000Z',
        state: 'review',
        payload: { front: 'manger', back: 'to eat' },
        cachedAt: '2026-12-20T08:55:00.000Z',
      };

      await db.put('active_cards', cardA);
      await db.put('active_cards', cardB);

      const todayCards = await db.getAllFromIndex('active_cards', 'by-loadout', 'today');
      expect(todayCards).toHaveLength(1);
      expect(todayCards[0]?.cardId).toBe('card-1');
    } finally {
      db.close();
    }
  });

  it('queues and deletes pending reviews in creation order', async () => {
    const db = await openQrimOfflineDb();
    try {
      const review1: PendingReviewRecord = {
        reviewId: 'rev-1',
        cardId: 'card-1',
        loadoutId: 'today',
        rating: 3,
        reviewedAt: '2026-12-20T09:01:00.000Z',
        durationMs: 1200,
        createdAt: '2026-12-20T09:01:00.000Z',
      };
      const review2: PendingReviewRecord = {
        reviewId: 'rev-2',
        cardId: 'card-2',
        loadoutId: 'today',
        rating: 4,
        reviewedAt: '2026-12-20T09:02:00.000Z',
        durationMs: 900,
        createdAt: '2026-12-20T09:02:00.000Z',
      };

      await db.put('pending_reviews', review2);
      await db.put('pending_reviews', review1);

      const queued = await db.getAllFromIndex('pending_reviews', 'by-created-at');
      expect(queued.map((r) => r.reviewId)).toEqual(['rev-1', 'rev-2']);

      await db.delete('pending_reviews', 'rev-1');
      const remaining = await db.getAll('pending_reviews');
      expect(remaining).toHaveLength(1);
      expect(remaining[0]?.reviewId).toBe('rev-2');
    } finally {
      db.close();
    }
  });
});
