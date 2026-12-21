import type { LoadoutDueCard, SubmitReviewItem } from '@qrim/shared';
import { type DBSchema, type IDBPDatabase, openDB } from 'idb';

export const QRIM_OFFLINE_DB_NAME = 'qrim-offline-v1';
export const QRIM_OFFLINE_DB_VERSION = 2;

export type OfflineActiveCard = {
  cardId: string;
  loadoutId: string;
  position: number;
  card: LoadoutDueCard;
  cachedAt: string;
};

/**
 * Offline review record storing the full canonical `SubmitReviewItem` payload
 * alongside local queue metadata for ordering and loadout scoping.
 */
export type PendingReviewRecord = SubmitReviewItem & {
  loadoutId: string;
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
 * Opens the Qrim offline IndexedDB database and initializes stores on upgrade.
 */
export async function openQrimOfflineDb(): Promise<QrimOfflineDb> {
  if (typeof indexedDB === 'undefined') {
    throw new Error('IndexedDB is only available in browser contexts');
  }

  return openDB<QrimOfflineSchema>(QRIM_OFFLINE_DB_NAME, QRIM_OFFLINE_DB_VERSION, {
    upgrade(db, oldVersion, _newVersion, transaction) {
      if (!db.objectStoreNames.contains('active_cards')) {
        const activeCards = db.createObjectStore('active_cards', { keyPath: 'cardId' });
        activeCards.createIndex('by-loadout', 'loadoutId');
      } else if (oldVersion < 2) {
        // v1 held untyped placeholder payloads rather than hydrated LoadoutDueCard records.
        void transaction.objectStore('active_cards').clear();
      }

      if (!db.objectStoreNames.contains('pending_reviews')) {
        const pendingReviews = db.createObjectStore('pending_reviews', { keyPath: 'reviewId' });
        pendingReviews.createIndex('by-created-at', 'createdAt');
      } else if (oldVersion < 2) {
        // v1 lacked full SubmitReviewItem fields required by POST /v1/reviews/batch.
        void transaction.objectStore('pending_reviews').clear();
      }
    },
  });
}

async function withOfflineDb<T>(operation: (db: QrimOfflineDb) => Promise<T>): Promise<T> {
  const db = await openQrimOfflineDb();
  try {
    return await operation(db);
  } finally {
    db.close();
  }
}

/**
 * Reads cached active cards for a loadout sorted by their saved session position.
 */
export async function getActiveCardsByLoadout(loadoutId: string): Promise<OfflineActiveCard[]> {
  return withOfflineDb(async (db) => {
    const records = await db.getAllFromIndex('active_cards', 'by-loadout', loadoutId);
    return records.sort((a, b) => a.position - b.position);
  });
}

function cloneLoadoutDueCard(card: LoadoutDueCard): LoadoutDueCard {
  return {
    ...card,
    content: {
      ...card.content,
      acceptedAnswers: [...card.content.acceptedAnswers],
      facets: {
        ...card.content.facets,
        topics: [...card.content.facets.topics],
        grammar: [...card.content.facets.grammar],
        userTags: [...card.content.facets.userTags],
      },
    },
    preview: {
      again: { ...card.preview.again },
      hard: { ...card.preview.hard },
      good: { ...card.preview.good },
      easy: { ...card.preview.easy },
    },
  };
}

/**
 * Atomically replaces all cached active cards for a loadout with a fresh server prefetch.
 */
export async function replaceActiveCardsForLoadout(
  loadoutId: string,
  cards: readonly LoadoutDueCard[],
  cachedAt: string = new Date().toISOString(),
): Promise<void> {
  await withOfflineDb(async (db) => {
    const tx = db.transaction('active_cards', 'readwrite');
    const index = tx.store.index('by-loadout');
    const existingKeys = await index.getAllKeys(loadoutId);
    await Promise.all(existingKeys.map((key) => tx.store.delete(key)));
    await Promise.all(
      cards.map((card, position) =>
        tx.store.put({
          cardId: card.id,
          loadoutId,
          position,
          card: cloneLoadoutDueCard(card),
          cachedAt,
        }),
      ),
    );
    await tx.done;
  });
}

/**
 * Persists an updated card snapshot and position in `active_cards` (e.g. after re-queuing).
 */
export async function upsertActiveCard(
  loadoutId: string,
  card: LoadoutDueCard,
  position: number,
  cachedAt: string = new Date().toISOString(),
): Promise<void> {
  await withOfflineDb(async (db) => {
    await db.put('active_cards', {
      cardId: card.id,
      loadoutId,
      position,
      card: cloneLoadoutDueCard(card),
      cachedAt,
    });
  });
}

/**
 * Removes a graduated card from `active_cards` across cached loadouts.
 */
export async function deleteActiveCard(cardId: string): Promise<void> {
  await withOfflineDb(async (db) => {
    await db.delete('active_cards', cardId);
  });
}

/**
 * Appends a review record to `pending_reviews` keyed by client-generated UUIDv7 `reviewId`.
 */
export async function enqueuePendingReview(record: PendingReviewRecord): Promise<void> {
  await withOfflineDb(async (db) => {
    await db.put('pending_reviews', record);
  });
}

/**
 * Returns all queued pending reviews ordered chronologically by creation time.
 */
export async function listPendingReviews(): Promise<PendingReviewRecord[]> {
  return withOfflineDb(async (db) => {
    return db.getAllFromIndex('pending_reviews', 'by-created-at');
  });
}

/**
 * Counts queued pending reviews currently waiting in IndexedDB.
 */
export async function countPendingReviews(): Promise<number> {
  return withOfflineDb(async (db) => {
    return db.count('pending_reviews');
  });
}

/**
 * Deletes confirmed `reviewId` entries from `pending_reviews` in a single transaction.
 */
export async function deletePendingReviews(reviewIds: readonly string[]): Promise<void> {
  if (reviewIds.length === 0) {
    return;
  }
  await withOfflineDb(async (db) => {
    const tx = db.transaction('pending_reviews', 'readwrite');
    await Promise.all(reviewIds.map((reviewId) => tx.store.delete(reviewId)));
    await tx.done;
  });
}

/**
 * Strips local queue metadata to produce the exact `SubmitReviewItem` API payload.
 */
export function toSubmitReviewItem(record: PendingReviewRecord): SubmitReviewItem {
  return {
    reviewId: record.reviewId,
    cardId: record.cardId,
    rating: record.rating,
    reviewTime: record.reviewTime,
    reviewType: record.reviewType,
    durationMs: record.durationMs,
    hintUsed: record.hintUsed,
    ...(record.answerGiven !== undefined ? { answerGiven: record.answerGiven } : {}),
    ...(record.correct !== undefined ? { correct: record.correct } : {}),
    ...(record.clientId !== undefined ? { clientId: record.clientId } : {}),
    ...(record.timezone !== undefined ? { timezone: record.timezone } : {}),
    ...(record.dayCutoffOffsetMins !== undefined
      ? { dayCutoffOffsetMins: record.dayCutoffOffsetMins }
      : {}),
  };
}
