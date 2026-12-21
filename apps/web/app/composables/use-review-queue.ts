import { useQueryClient } from '@tanstack/vue-query';
import { type Ref, getCurrentScope, onScopeDispose, readonly, ref } from 'vue';
import { useApiClient } from '~/lib/api';
import {
  type PendingReviewRecord,
  countPendingReviews,
  deletePendingReviews,
  enqueuePendingReview,
  listPendingReviews,
  toSubmitReviewItem,
} from '~/lib/offline-db';
import { invalidateAfterReviewBatch, postReviewBatch } from '~/queries/reviews.queries';

export const REVIEW_QUEUE_FLUSH_THRESHOLD = 5;
export const MAX_REVIEW_BATCH_SIZE = 500;

export type ReviewQueueSyncState =
  | { status: 'idle'; pendingCount: number }
  | { status: 'syncing'; pendingCount: number }
  | { status: 'error'; pendingCount: number; message: string };

export type ReviewQueueFlushResult =
  | { status: 'idle'; flushedCount: number; pendingCount: number }
  | { status: 'synced'; flushedCount: number; pendingCount: number }
  | { status: 'error'; flushedCount: number; pendingCount: number; message: string };

export type UseReviewQueueReturn = {
  syncState: Readonly<Ref<ReviewQueueSyncState>>;
  enqueueReview: (record: PendingReviewRecord) => Promise<number>;
  flushNow: () => Promise<ReviewQueueFlushResult>;
  refreshPendingCount: () => Promise<number>;
};

const sharedSyncState = ref<ReviewQueueSyncState>({ status: 'idle', pendingCount: 0 });
let sharedInFlightFlush: Promise<ReviewQueueFlushResult> | null = null;
const activeFlushers = new Set<() => Promise<ReviewQueueFlushResult>>();
let listenersAttached = false;

function extractErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message.length > 0) {
    return error.message;
  }
  return 'Failed to sync pending reviews';
}

function updatePendingCount(pendingCount: number): void {
  const current = sharedSyncState.value;
  if (current.status === 'syncing') {
    sharedSyncState.value = { status: 'syncing', pendingCount };
  } else if (current.status === 'error') {
    sharedSyncState.value = { status: 'error', pendingCount, message: current.message };
  } else {
    sharedSyncState.value = { status: 'idle', pendingCount };
  }
}

function triggerActiveFlusher(): void {
  const first = activeFlushers.values().next().value;
  if (first) {
    void first();
  }
}

function handleOnline(): void {
  triggerActiveFlusher();
}

function handleFocus(): void {
  triggerActiveFlusher();
}

function handleVisibilityChange(): void {
  if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
    triggerActiveFlusher();
  }
}

function attachGlobalListeners(): void {
  if (listenersAttached || typeof window === 'undefined' || typeof document === 'undefined') {
    return;
  }
  window.addEventListener('online', handleOnline);
  window.addEventListener('focus', handleFocus);
  document.addEventListener('visibilitychange', handleVisibilityChange);
  listenersAttached = true;
}

function detachGlobalListeners(): void {
  if (!listenersAttached || typeof window === 'undefined' || typeof document === 'undefined') {
    return;
  }
  window.removeEventListener('online', handleOnline);
  window.removeEventListener('focus', handleFocus);
  document.removeEventListener('visibilitychange', handleVisibilityChange);
  listenersAttached = false;
}

/**
 * Resets module-level sync state and event listeners for isolated unit tests.
 */
export function resetReviewQueueState(): void {
  sharedSyncState.value = { status: 'idle', pendingCount: 0 };
  sharedInFlightFlush = null;
  activeFlushers.clear();
  detachGlobalListeners();
}

/**
 * Manages the IndexedDB offline review queue and idempotent batch syncing to
 * `POST /v1/reviews/batch`.
 */
export function useReviewQueue(): UseReviewQueueReturn {
  const client = useApiClient();
  const queryClient = useQueryClient();

  async function refreshPendingCount(): Promise<number> {
    if (typeof indexedDB === 'undefined') {
      return 0;
    }
    const count = await countPendingReviews();
    updatePendingCount(count);
    return count;
  }

  async function runFlush(): Promise<ReviewQueueFlushResult> {
    let totalFlushed = 0;

    try {
      while (true) {
        const pending = await listPendingReviews();
        if (pending.length === 0) {
          sharedSyncState.value = { status: 'idle', pendingCount: 0 };
          return totalFlushed > 0
            ? { status: 'synced', flushedCount: totalFlushed, pendingCount: 0 }
            : { status: 'idle', flushedCount: 0, pendingCount: 0 };
        }

        sharedSyncState.value = { status: 'syncing', pendingCount: pending.length };
        const batch = pending.slice(0, MAX_REVIEW_BATCH_SIZE);
        const response = await postReviewBatch(client, {
          reviews: batch.map(toSubmitReviewItem),
        });

        const confirmedIds = response.results.map((item) => item.reviewId);
        if (confirmedIds.length === 0) {
          const message = 'Server did not confirm any queued reviews';
          sharedSyncState.value = { status: 'error', pendingCount: pending.length, message };
          return {
            status: 'error',
            flushedCount: totalFlushed,
            pendingCount: pending.length,
            message,
          };
        }

        // Delete confirmed rows before invalidating so any immediate refetch sees a clean queue.
        await deletePendingReviews(confirmedIds);
        totalFlushed += confirmedIds.length;
        await invalidateAfterReviewBatch(queryClient);
      }
    } catch (error) {
      const message = extractErrorMessage(error);
      let remainingCount = sharedSyncState.value.pendingCount;
      try {
        remainingCount = await countPendingReviews();
      } catch (countError) {
        console.warn('Failed to recount pending reviews after flush error', countError);
      }
      sharedSyncState.value = { status: 'error', pendingCount: remainingCount, message };
      return {
        status: 'error',
        flushedCount: totalFlushed,
        pendingCount: remainingCount,
        message,
      };
    }
  }

  function flushNow(): Promise<ReviewQueueFlushResult> {
    if (sharedInFlightFlush !== null) {
      return sharedInFlightFlush;
    }
    const promise = runFlush().finally(() => {
      sharedInFlightFlush = null;
    });
    sharedInFlightFlush = promise;
    return promise;
  }

  async function enqueueReview(record: PendingReviewRecord): Promise<number> {
    await enqueuePendingReview(record);
    const pendingCount = await refreshPendingCount();
    // Flush every 5 queued reviews without blocking local card advancement.
    if (pendingCount > 0 && pendingCount % REVIEW_QUEUE_FLUSH_THRESHOLD === 0) {
      void flushNow();
    }
    return pendingCount;
  }

  if (typeof indexedDB !== 'undefined') {
    void refreshPendingCount().catch((error: unknown) => {
      console.warn('Failed to load initial pending review count', error);
    });
  }

  if (getCurrentScope()) {
    activeFlushers.add(flushNow);
    attachGlobalListeners();
    onScopeDispose(() => {
      activeFlushers.delete(flushNow);
      if (activeFlushers.size === 0) {
        detachGlobalListeners();
      }
    });
  }

  return {
    syncState: readonly(sharedSyncState),
    enqueueReview,
    flushNow,
    refreshPendingCount,
  };
}
