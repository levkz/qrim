import type { CardDirection, CardState, SkillTemplate, TargetItemType } from '@qrim/shared';
import { and, asc, count, desc, eq, gt, gte, inArray, isNull, lt, lte, ne, or } from 'drizzle-orm';
import type { Database, Transaction } from '../../db/client';
import {
  type CardRow,
  type NewCardRow,
  type NewReviewLogRow,
  type ReviewLogRow,
  cards,
  reviewLog,
} from './schema';

export type Db = Database | Transaction;

export type SrsListCardsFilter = {
  deckId?: string | undefined;
  targetItemType?: TargetItemType | undefined;
  targetItemId?: string | undefined;
  skillTemplate?: SkillTemplate | undefined;
  direction?: CardDirection | undefined;
  state?: CardState | undefined;
  cursor?: string | undefined;
  limit: number;
};

export type SrsListDueFilter = {
  asOf: Date;
  deckId?: string | undefined;
  skillTemplate?: SkillTemplate | undefined;
  direction?: CardDirection | undefined;
  includeNew: boolean;
  cursorDueAt?: Date | undefined;
  cursorId?: string | undefined;
  limit: number;
};

export type SrsListReviewsFilter = {
  cardId?: string | undefined;
  since?: Date | undefined;
  until?: Date | undefined;
  order: 'asc' | 'desc';
  cursorTime?: Date | undefined;
  cursorId?: string | undefined;
  limit: number;
};

export type CardStatePatch = {
  state: CardState;
  stability: number;
  difficulty: number;
  reps: number;
  lapses: number;
  scheduledDays: number;
  learningStep: number;
  dueAt: Date;
  lastReviewAt: Date | null;
  buriedUntil: Date | null;
};

export type CardMetadataPatch = {
  suspended?: boolean | undefined;
  desiredRetention?: number | undefined;
  buriedUntil?: Date | null | undefined;
};

export type SrsStatsSnapshot = {
  totalCards: number;
  dueCards: number;
  buriedCards: number;
  suspendedCards: number;
  cardsByState: {
    new: number;
    learning: number;
    review: number;
    relearning: number;
  };
  totalReviews: number;
  scheduledReviews: number;
};

export interface SrsRepository {
  findCardById(db: Db, cardId: string, options?: { forUpdate?: boolean }): Promise<CardRow | null>;
  findCardByTuple(
    db: Db,
    userId: string,
    targetItemType: TargetItemType,
    targetItemId: string,
    skillTemplate: SkillTemplate,
    direction: CardDirection,
  ): Promise<CardRow | null>;
  listCards(db: Db, userId: string, filter: SrsListCardsFilter): Promise<CardRow[]>;
  listDueCards(db: Db, userId: string, filter: SrsListDueFilter): Promise<CardRow[]>;
  createCard(db: Db, row: NewCardRow): Promise<CardRow>;
  updateCardState(db: Db, cardId: string, patch: CardStatePatch): Promise<CardRow | null>;
  updateCardMetadata(db: Db, cardId: string, patch: CardMetadataPatch): Promise<CardRow | null>;
  softDeleteCard(db: Db, cardId: string): Promise<void>;

  findSiblingCards(db: Db, card: CardRow): Promise<CardRow[]>;
  buryCards(db: Db, cardIds: readonly string[], buriedUntil: Date): Promise<string[]>;

  findReviewLogsByIds(db: Db, reviewIds: readonly string[]): Promise<ReviewLogRow[]>;
  insertReviewLogIdempotent(
    db: Db,
    row: NewReviewLogRow,
  ): Promise<{ row: ReviewLogRow; inserted: boolean }>;
  listReviewLogs(db: Db, userId: string, filter: SrsListReviewsFilter): Promise<ReviewLogRow[]>;
  listAllUserReviewLogs(db: Db, userId: string): Promise<ReviewLogRow[]>;
  listAllUserCards(db: Db, userId: string): Promise<CardRow[]>;
  getStats(db: Db, userId: string, asOf: Date): Promise<SrsStatsSnapshot>;
}

/** Drizzle-backed repository for SRS `cards` and append-only `review_log`. */
export function createSrsRepository(): SrsRepository {
  return {
    async findCardById(db, cardId, options) {
      const query = db
        .select()
        .from(cards)
        .where(and(eq(cards.id, cardId), isNull(cards.deletedAt)))
        .limit(1);
      const rows = options?.forUpdate ? await query.for('update') : await query;
      return rows[0] ?? null;
    },

    async findCardByTuple(db, userId, targetItemType, targetItemId, skillTemplate, direction) {
      const [row] = await db
        .select()
        .from(cards)
        .where(
          and(
            eq(cards.userId, userId),
            eq(cards.targetItemType, targetItemType),
            eq(cards.targetItemId, targetItemId),
            eq(cards.skillTemplate, skillTemplate),
            eq(cards.direction, direction),
            isNull(cards.deletedAt),
          ),
        )
        .limit(1);
      return row ?? null;
    },

    async listCards(db, userId, filter) {
      const conditions = [eq(cards.userId, userId), isNull(cards.deletedAt)];
      if (filter.deckId) {
        conditions.push(eq(cards.deckId, filter.deckId));
      }
      if (filter.targetItemType) {
        conditions.push(eq(cards.targetItemType, filter.targetItemType));
      }
      if (filter.targetItemId) {
        conditions.push(eq(cards.targetItemId, filter.targetItemId));
      }
      if (filter.skillTemplate) {
        conditions.push(eq(cards.skillTemplate, filter.skillTemplate));
      }
      if (filter.direction) {
        conditions.push(eq(cards.direction, filter.direction));
      }
      if (filter.state) {
        conditions.push(eq(cards.state, filter.state));
      }
      if (filter.cursor) {
        conditions.push(gt(cards.id, filter.cursor));
      }

      return db
        .select()
        .from(cards)
        .where(and(...conditions))
        .orderBy(asc(cards.id))
        .limit(filter.limit + 1);
    },

    async listDueCards(db, userId, filter) {
      const unburiedCondition = or(isNull(cards.buriedUntil), lte(cards.buriedUntil, filter.asOf));
      const conditions = [
        eq(cards.userId, userId),
        isNull(cards.deletedAt),
        eq(cards.suspended, false),
        lte(cards.dueAt, filter.asOf),
      ];
      if (unburiedCondition) {
        conditions.push(unburiedCondition);
      }
      if (!filter.includeNew) {
        conditions.push(ne(cards.state, 'new'));
      }
      if (filter.deckId) {
        conditions.push(eq(cards.deckId, filter.deckId));
      }
      if (filter.skillTemplate) {
        conditions.push(eq(cards.skillTemplate, filter.skillTemplate));
      }
      if (filter.direction) {
        conditions.push(eq(cards.direction, filter.direction));
      }
      if (filter.cursorDueAt && filter.cursorId) {
        const cursorCondition = or(
          gt(cards.dueAt, filter.cursorDueAt),
          and(eq(cards.dueAt, filter.cursorDueAt), gt(cards.id, filter.cursorId)),
        );
        if (cursorCondition) {
          conditions.push(cursorCondition);
        }
      }

      return db
        .select()
        .from(cards)
        .where(and(...conditions))
        .orderBy(asc(cards.dueAt), asc(cards.id))
        .limit(filter.limit + 1);
    },

    async createCard(db, row) {
      const [created] = await db.insert(cards).values(row).returning();
      if (!created) {
        throw new Error('Failed to create SRS card');
      }
      return created;
    },

    async updateCardState(db, cardId, patch) {
      const [updated] = await db
        .update(cards)
        .set({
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
          updatedAt: new Date(),
        })
        .where(and(eq(cards.id, cardId), isNull(cards.deletedAt)))
        .returning();
      return updated ?? null;
    },

    async updateCardMetadata(db, cardId, patch) {
      const updates: Partial<NewCardRow> = { updatedAt: new Date() };
      if (patch.suspended !== undefined) {
        updates.suspended = patch.suspended;
      }
      if (patch.desiredRetention !== undefined) {
        updates.desiredRetention = patch.desiredRetention;
      }
      if (patch.buriedUntil !== undefined) {
        updates.buriedUntil = patch.buriedUntil;
      }

      const [updated] = await db
        .update(cards)
        .set(updates)
        .where(and(eq(cards.id, cardId), isNull(cards.deletedAt)))
        .returning();
      return updated ?? null;
    },

    async softDeleteCard(db, cardId) {
      await db
        .update(cards)
        .set({ deletedAt: new Date(), updatedAt: new Date() })
        .where(and(eq(cards.id, cardId), isNull(cards.deletedAt)));
    },

    async findSiblingCards(db, card) {
      const siblingMatchers = [
        and(
          eq(cards.targetItemType, card.targetItemType),
          eq(cards.targetItemId, card.targetItemId),
        ),
      ];
      if (card.senseId) {
        siblingMatchers.push(eq(cards.senseId, card.senseId));
      }
      if (card.lexemeId) {
        siblingMatchers.push(eq(cards.lexemeId, card.lexemeId));
      }
      if (card.siblingGroupKey) {
        siblingMatchers.push(eq(cards.siblingGroupKey, card.siblingGroupKey));
      }

      const matcherOr = or(...siblingMatchers);
      if (!matcherOr) {
        return [];
      }

      return db
        .select()
        .from(cards)
        .where(
          and(
            eq(cards.userId, card.userId),
            ne(cards.id, card.id),
            isNull(cards.deletedAt),
            matcherOr,
          ),
        );
    },

    async buryCards(db, cardIds, buriedUntil) {
      if (cardIds.length === 0) {
        return [];
      }
      const buryCondition = or(isNull(cards.buriedUntil), lt(cards.buriedUntil, buriedUntil));
      const conditions = [inArray(cards.id, [...cardIds]), isNull(cards.deletedAt)];
      if (buryCondition) {
        conditions.push(buryCondition);
      }
      const updated = await db
        .update(cards)
        .set({ buriedUntil, updatedAt: new Date() })
        .where(and(...conditions))
        .returning({ id: cards.id });
      return updated.map((r) => r.id);
    },

    async findReviewLogsByIds(db, reviewIds) {
      if (reviewIds.length === 0) {
        return [];
      }
      return db
        .select()
        .from(reviewLog)
        .where(inArray(reviewLog.reviewId, [...reviewIds]));
    },

    async insertReviewLogIdempotent(db, row) {
      const [inserted] = await db
        .insert(reviewLog)
        .values(row)
        .onConflictDoNothing({ target: reviewLog.reviewId })
        .returning();

      if (inserted) {
        return { row: inserted, inserted: true };
      }

      const [existing] = await db
        .select()
        .from(reviewLog)
        .where(eq(reviewLog.reviewId, row.reviewId))
        .limit(1);

      if (!existing) {
        throw new Error(`Failed to insert or retrieve review_log ${row.reviewId}`);
      }
      return { row: existing, inserted: false };
    },

    async listReviewLogs(db, userId, filter) {
      const conditions = [eq(reviewLog.userId, userId)];
      if (filter.cardId) {
        conditions.push(eq(reviewLog.cardId, filter.cardId));
      }
      if (filter.since) {
        conditions.push(gte(reviewLog.reviewTime, filter.since));
      }
      if (filter.until) {
        conditions.push(lte(reviewLog.reviewTime, filter.until));
      }
      if (filter.cursorTime && filter.cursorId) {
        const cursorCond =
          filter.order === 'asc'
            ? or(
                gt(reviewLog.reviewTime, filter.cursorTime),
                and(
                  eq(reviewLog.reviewTime, filter.cursorTime),
                  gt(reviewLog.reviewId, filter.cursorId),
                ),
              )
            : or(
                lt(reviewLog.reviewTime, filter.cursorTime),
                and(
                  eq(reviewLog.reviewTime, filter.cursorTime),
                  lt(reviewLog.reviewId, filter.cursorId),
                ),
              );
        if (cursorCond) {
          conditions.push(cursorCond);
        }
      }

      const orderClauses =
        filter.order === 'asc'
          ? [asc(reviewLog.reviewTime), asc(reviewLog.reviewId)]
          : [desc(reviewLog.reviewTime), desc(reviewLog.reviewId)];

      return db
        .select()
        .from(reviewLog)
        .where(and(...conditions))
        .orderBy(...orderClauses)
        .limit(filter.limit + 1);
    },

    async listAllUserReviewLogs(db, userId) {
      return db
        .select()
        .from(reviewLog)
        .where(eq(reviewLog.userId, userId))
        .orderBy(asc(reviewLog.reviewTime), asc(reviewLog.reviewId));
    },

    async listAllUserCards(db, userId) {
      return db
        .select()
        .from(cards)
        .where(and(eq(cards.userId, userId), isNull(cards.deletedAt)))
        .orderBy(asc(cards.createdAt));
    },

    async getStats(db, userId, asOf) {
      const userCards = await db
        .select({
          state: cards.state,
          dueAt: cards.dueAt,
          buriedUntil: cards.buriedUntil,
          suspended: cards.suspended,
        })
        .from(cards)
        .where(and(eq(cards.userId, userId), isNull(cards.deletedAt)));

      let dueCards = 0;
      let buriedCards = 0;
      let suspendedCards = 0;
      const cardsByState = {
        new: 0,
        learning: 0,
        review: 0,
        relearning: 0,
      };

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

      const reviewCounts = await db
        .select({
          reviewType: reviewLog.reviewType,
          total: count(),
        })
        .from(reviewLog)
        .where(eq(reviewLog.userId, userId))
        .groupBy(reviewLog.reviewType);

      let totalReviews = 0;
      let scheduledReviews = 0;
      for (const row of reviewCounts) {
        const n = Number(row.total);
        totalReviews += n;
        if (row.reviewType === 'scheduled') {
          scheduledReviews += n;
        }
      }

      return {
        totalCards: userCards.length,
        dueCards,
        buriedCards,
        suspendedCards,
        cardsByState,
        totalReviews,
        scheduledReviews,
      };
    },
  };
}
