import type { Database } from '../../db/client';
import type { OutboxEventInput } from '../../db/outbox';
import type { SrsRepository } from './repository';
import type { CardRow, ReviewLogRow } from './schema';

/**
 * In-memory fake SRS repository mirroring PostgreSQL `cards` and append-only `review_log`
 * semantics (including `ON CONFLICT DO NOTHING` deduplication and sibling matching).
 */
export function makeFakeSrsRepo(): {
  repo: SrsRepository;
  cardStore: Map<string, CardRow>;
  reviewStore: Map<string, ReviewLogRow>;
} {
  const cardStore = new Map<string, CardRow>();
  const reviewStore = new Map<string, ReviewLogRow>();
  let clockTick = 0;

  const nextNow = () => new Date(Date.UTC(2026, 11, 17, 8, 0, clockTick++));

  const repo: SrsRepository = {
    async findCardById(_db, cardId) {
      const row = cardStore.get(cardId);
      return row && !row.deletedAt ? row : null;
    },

    async findCardByTuple(_db, userId, targetItemType, targetItemId, skillTemplate, direction) {
      for (const row of cardStore.values()) {
        if (
          !row.deletedAt &&
          row.userId === userId &&
          row.targetItemType === targetItemType &&
          row.targetItemId === targetItemId &&
          row.skillTemplate === skillTemplate &&
          row.direction === direction
        ) {
          return row;
        }
      }
      return null;
    },

    async listCards(_db, userId, filter) {
      return Array.from(cardStore.values())
        .filter((c) => {
          if (c.deletedAt || c.userId !== userId) return false;
          if (filter.deckId && c.deckId !== filter.deckId) return false;
          if (filter.targetItemType && c.targetItemType !== filter.targetItemType) return false;
          if (filter.targetItemId && c.targetItemId !== filter.targetItemId) return false;
          if (filter.skillTemplate && c.skillTemplate !== filter.skillTemplate) return false;
          if (filter.direction && c.direction !== filter.direction) return false;
          if (filter.state && c.state !== filter.state) return false;
          if (filter.cursor && c.id <= filter.cursor) return false;
          return true;
        })
        .sort((a, b) => a.id.localeCompare(b.id))
        .slice(0, filter.limit + 1);
    },

    async listDueCards(_db, userId, filter) {
      return Array.from(cardStore.values())
        .filter((c) => {
          if (c.deletedAt || c.userId !== userId || c.suspended) return false;
          if (c.dueAt > filter.asOf) return false;
          if (c.buriedUntil && c.buriedUntil > filter.asOf) return false;
          if (!filter.includeNew && c.state === 'new') return false;
          if (filter.deckId && c.deckId !== filter.deckId) return false;
          if (filter.skillTemplate && c.skillTemplate !== filter.skillTemplate) return false;
          if (filter.direction && c.direction !== filter.direction) return false;
          if (filter.cursorDueAt && filter.cursorId) {
            const cmpTime = c.dueAt.getTime() - filter.cursorDueAt.getTime();
            if (cmpTime < 0) return false;
            if (cmpTime === 0 && c.id <= filter.cursorId) return false;
          }
          return true;
        })
        .sort((a, b) => {
          const timeDiff = a.dueAt.getTime() - b.dueAt.getTime();
          return timeDiff !== 0 ? timeDiff : a.id.localeCompare(b.id);
        })
        .slice(0, filter.limit + 1);
    },

    async createCard(_db, row) {
      const ts = nextNow();
      const created: CardRow = {
        id: row.id,
        userId: row.userId,
        deckId: row.deckId ?? null,
        targetItemType: row.targetItemType,
        targetItemId: row.targetItemId,
        targetRevision: row.targetRevision ?? null,
        senseId: row.senseId ?? null,
        lexemeId: row.lexemeId ?? null,
        siblingGroupKey: row.siblingGroupKey ?? null,
        skillTemplate: row.skillTemplate,
        direction: row.direction,
        state: row.state ?? 'new',
        stability: row.stability ?? 0,
        difficulty: row.difficulty ?? 0,
        reps: row.reps ?? 0,
        lapses: row.lapses ?? 0,
        scheduledDays: row.scheduledDays ?? 0,
        learningStep: row.learningStep ?? 0,
        dueAt: row.dueAt ?? ts,
        lastReviewAt: row.lastReviewAt ?? null,
        buriedUntil: row.buriedUntil ?? null,
        suspended: row.suspended ?? false,
        schedulerId: row.schedulerId ?? 'fsrs-6',
        paramsHash: row.paramsHash,
        desiredRetention: row.desiredRetention ?? 0.9,
        createdAt: ts,
        updatedAt: ts,
        deletedAt: null,
      };
      cardStore.set(created.id, created);
      return created;
    },

    async updateCardState(_db, cardId, patch) {
      const current = cardStore.get(cardId);
      if (!current || current.deletedAt) return null;
      const updated: CardRow = {
        ...current,
        state: patch.state,
        stability: patch.stability,
        difficulty: patch.difficulty,
        reps: patch.reps,
        lapses: patch.lapses,
        scheduledDays: patch.scheduledDays,
        learningStep: patch.learningStep,
        dueAt: patch.dueAt,
        lastReviewAt: patch.lastReviewAt,
        buriedUntil: patch.buriedUntil,
        updatedAt: nextNow(),
      };
      cardStore.set(cardId, updated);
      return updated;
    },

    async updateCardMetadata(_db, cardId, patch) {
      const current = cardStore.get(cardId);
      if (!current || current.deletedAt) return null;
      const updated: CardRow = {
        ...current,
        ...(patch.suspended !== undefined ? { suspended: patch.suspended } : {}),
        ...(patch.desiredRetention !== undefined
          ? { desiredRetention: patch.desiredRetention }
          : {}),
        ...(patch.buriedUntil !== undefined ? { buriedUntil: patch.buriedUntil } : {}),
        updatedAt: nextNow(),
      };
      cardStore.set(cardId, updated);
      return updated;
    },

    async softDeleteCard(_db, cardId) {
      const current = cardStore.get(cardId);
      if (!current || current.deletedAt) return;
      cardStore.set(cardId, { ...current, deletedAt: nextNow(), updatedAt: nextNow() });
    },

    async findSiblingCards(_db, card) {
      return Array.from(cardStore.values()).filter((candidate) => {
        if (candidate.deletedAt || candidate.userId !== card.userId || candidate.id === card.id) {
          return false;
        }
        if (
          candidate.targetItemType === card.targetItemType &&
          candidate.targetItemId === card.targetItemId
        ) {
          return true;
        }
        if (card.senseId && candidate.senseId === card.senseId) {
          return true;
        }
        if (card.lexemeId && candidate.lexemeId === card.lexemeId) {
          return true;
        }
        if (card.siblingGroupKey && candidate.siblingGroupKey === card.siblingGroupKey) {
          return true;
        }
        return false;
      });
    },

    async buryCards(_db, cardIds, buriedUntil) {
      const buried: string[] = [];
      for (const id of cardIds) {
        const current = cardStore.get(id);
        if (!current || current.deletedAt) continue;
        if (!current.buriedUntil || current.buriedUntil < buriedUntil) {
          cardStore.set(id, { ...current, buriedUntil, updatedAt: nextNow() });
          buried.push(id);
        }
      }
      return buried;
    },

    async findReviewLogsByIds(_db, reviewIds) {
      const rows: ReviewLogRow[] = [];
      for (const id of reviewIds) {
        const found = reviewStore.get(id);
        if (found) rows.push(found);
      }
      return rows;
    },

    async insertReviewLogIdempotent(_db, row) {
      const existing = reviewStore.get(row.reviewId);
      if (existing) {
        return { row: existing, inserted: false };
      }
      const created: ReviewLogRow = {
        reviewId: row.reviewId,
        userId: row.userId,
        cardId: row.cardId,
        targetItemType: row.targetItemType,
        targetItemId: row.targetItemId,
        targetRevision: row.targetRevision ?? null,
        reviewTime: row.reviewTime,
        dayCutoffOffsetMins: row.dayCutoffOffsetMins,
        timezone: row.timezone,
        rating: row.rating,
        stateBefore: row.stateBefore,
        stateAfter: row.stateAfter,
        reviewType: row.reviewType ?? 'scheduled',
        elapsedSeconds: row.elapsedSeconds ?? 0,
        scheduledIntervalDays: row.scheduledIntervalDays ?? 0,
        dBefore: row.dBefore,
        sBefore: row.sBefore,
        dAfter: row.dAfter,
        sAfter: row.sAfter,
        schedulerId: row.schedulerId ?? 'fsrs-6',
        paramsHash: row.paramsHash,
        skillTemplate: row.skillTemplate,
        direction: row.direction,
        durationMs: row.durationMs ?? 0,
        answerGiven: row.answerGiven ?? null,
        correct: row.correct ?? null,
        hintUsed: row.hintUsed ?? false,
        clientId: row.clientId ?? null,
        createdAt: nextNow(),
      };
      reviewStore.set(created.reviewId, created);
      return { row: created, inserted: true };
    },

    async listReviewLogs(_db, userId, filter) {
      return Array.from(reviewStore.values())
        .filter((r) => {
          if (r.userId !== userId) return false;
          if (filter.cardId && r.cardId !== filter.cardId) return false;
          if (filter.since && r.reviewTime < filter.since) return false;
          if (filter.until && r.reviewTime > filter.until) return false;
          if (filter.cursorTime && filter.cursorId) {
            const cmp = r.reviewTime.getTime() - filter.cursorTime.getTime();
            if (filter.order === 'asc') {
              if (cmp < 0) return false;
              if (cmp === 0 && r.reviewId <= filter.cursorId) return false;
            } else {
              if (cmp > 0) return false;
              if (cmp === 0 && r.reviewId >= filter.cursorId) return false;
            }
          }
          return true;
        })
        .sort((a, b) => {
          const cmp = a.reviewTime.getTime() - b.reviewTime.getTime();
          const primary = filter.order === 'asc' ? cmp : -cmp;
          if (primary !== 0) return primary;
          return filter.order === 'asc'
            ? a.reviewId.localeCompare(b.reviewId)
            : b.reviewId.localeCompare(a.reviewId);
        })
        .slice(0, filter.limit + 1);
    },

    async listAllUserReviewLogs(_db, userId) {
      return Array.from(reviewStore.values())
        .filter((r) => r.userId === userId)
        .sort(
          (a, b) =>
            a.reviewTime.getTime() - b.reviewTime.getTime() || a.reviewId.localeCompare(b.reviewId),
        );
    },

    async listAllUserCards(_db, userId) {
      return Array.from(cardStore.values())
        .filter((c) => !c.deletedAt && c.userId === userId)
        .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
    },

    async getStats(_db, userId, asOf) {
      const userCards = Array.from(cardStore.values()).filter(
        (c) => !c.deletedAt && c.userId === userId,
      );
      let dueCards = 0;
      let buriedCards = 0;
      let suspendedCards = 0;
      const cardsByState = { new: 0, learning: 0, review: 0, relearning: 0 };

      for (const c of userCards) {
        if (c.state === 'new') cardsByState.new++;
        else if (c.state === 'learning') cardsByState.learning++;
        else if (c.state === 'review') cardsByState.review++;
        else if (c.state === 'relearning') cardsByState.relearning++;

        if (c.suspended) {
          suspendedCards++;
          continue;
        }
        if (c.buriedUntil && c.buriedUntil > asOf) {
          buriedCards++;
          continue;
        }
        if (c.dueAt <= asOf) {
          dueCards++;
        }
      }

      const userReviews = Array.from(reviewStore.values()).filter((r) => r.userId === userId);
      const scheduledReviews = userReviews.filter((r) => r.reviewType === 'scheduled').length;

      return {
        totalCards: userCards.length,
        dueCards,
        buriedCards,
        suspendedCards,
        cardsByState,
        totalReviews: userReviews.length,
        scheduledReviews,
      };
    },
  };

  return { repo, cardStore, reviewStore };
}

export function makeFakeDb(outboxLog: OutboxEventInput[] = []): Database {
  const fakeDb = {
    insert() {
      return {
        values(event: OutboxEventInput) {
          outboxLog.push(event);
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
