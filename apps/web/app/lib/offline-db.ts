import { type DBSchema, type IDBPDatabase, openDB } from 'idb';

export const QRIM_OFFLINE_DB_NAME = 'qrim-offline-v1';
export const QRIM_OFFLINE_DB_VERSION = 1;

export type OfflineCardState = 'new' | 'learning' | 'review' | 'relearning';

export type OfflineActiveCard = {
  cardId: string;
  loadoutId: string;
  deckId: string;
  dueAt: string;
  state: OfflineCardState;
  payload: Record<string, unknown>;
  cachedAt: string;
};

export type OfflineReviewRating = 1 | 2 | 3 | 4;

export type PendingReviewRecord = {
  reviewId: string;
  cardId: string;
  loadoutId: string;
  rating: OfflineReviewRating;
  reviewedAt: string;
  durationMs: number;
  createdAt: string;
};

export interface QrimOfflineSchema extends DBSchema {
  active_cards: {
    key: string;
    value: OfflineActiveCard;
    indexes: {
      'by-loadout': string;
    };
  };
  pending_reviews: {
    key: string;
    value: PendingReviewRecord;
    indexes: {
      'by-created-at': string;
    };
  };
}

export type QrimOfflineDb = IDBPDatabase<QrimOfflineSchema>;

/**
 * Opens the Qrim offline IndexedDB database and initializes stores on first upgrade.
 */
export async function openQrimOfflineDb(): Promise<QrimOfflineDb> {
  if (typeof indexedDB === 'undefined') {
    throw new Error('IndexedDB is only available in browser contexts');
  }

  return openDB<QrimOfflineSchema>(QRIM_OFFLINE_DB_NAME, QRIM_OFFLINE_DB_VERSION, {
    upgrade(db) {
      if (!db.objectStoreNames.contains('active_cards')) {
        const activeCards = db.createObjectStore('active_cards', { keyPath: 'cardId' });
        activeCards.createIndex('by-loadout', 'loadoutId');
      }

      if (!db.objectStoreNames.contains('pending_reviews')) {
        const pendingReviews = db.createObjectStore('pending_reviews', { keyPath: 'reviewId' });
        pendingReviews.createIndex('by-created-at', 'createdAt');
      }
    },
  });
}
