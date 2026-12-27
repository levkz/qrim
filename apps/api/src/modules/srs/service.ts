import {
  type CardDirection,
  type CardState,
  type CreateSrsCardInput,
  type EnrollSrsCardsInput,
  type EnrollSrsCardsResponse,
  type ReviewBatchResponse,
  type ReviewBatchResultItem,
  type ReviewLogEntry,
  type ReviewLogPage,
  type ReviewLogQuery,
  type ReviewRating,
  type ReviewType,
  type SchedulerId,
  type SkillTemplate,
  type SrsCard,
  type SrsCardDetail,
  type SrsCardPage,
  type SrsCardPreview,
  type SrsCardsQuery,
  type SrsDueQuery,
  type SrsStats,
  type SubmitReviewBatchInput,
  type TargetItemType,
  type UpdateSrsCardInput,
  createId,
  defaultDirectionForSkill,
  normalizeNfc,
} from '@qrim/shared';
import type { Database } from '../../db/client';
import { type OutboxEventInput, writeOutboxEvent } from '../../db/outbox';
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from '../../lib/errors';
import type { UsersService } from '../users';
import type { Db, SrsRepository } from './repository';
import {
  OPTIMIZATION_MIN_SCHEDULED_REVIEWS,
  type SrsMemorySnapshot,
  type SrsScheduleOutcome,
  type SrsScheduler,
  nextStudyDayStart,
} from './scheduler';
import type { CardRow, ReviewLogRow } from './schema';

export interface SrsService {
  createCard(userId: string, input: CreateSrsCardInput): Promise<SrsCard>;
  enrollTarget(userId: string, input: EnrollSrsCardsInput): Promise<EnrollSrsCardsResponse>;
  listCards(userId: string, query: SrsCardsQuery): Promise<SrsCardPage>;
  listDueCards(userId: string, query: SrsDueQuery): Promise<SrsCardPage>;
  getCardDetail(userId: string, cardId: string, asOf?: Date): Promise<SrsCardDetail>;
  previewCard(card: SrsCard, asOf?: Date): Promise<SrsCardPreview>;
  updateCard(userId: string, cardId: string, input: UpdateSrsCardInput): Promise<SrsCard>;
  deleteCard(userId: string, cardId: string): Promise<void>;
  submitReviewBatch(userId: string, input: SubmitReviewBatchInput): Promise<ReviewBatchResponse>;
  listReviewLogs(userId: string, query: ReviewLogQuery): Promise<ReviewLogPage>;
  exportReviewLogs(userId: string): Promise<ReviewLogEntry[]>;
  getAllUserCards(userId: string): Promise<SrsCard[]>;
  getStats(userId: string, asOf?: Date): Promise<SrsStats>;
}

export type CreateSrsServiceDeps = {
  db: Database;
  repo: SrsRepository;
  scheduler: SrsScheduler;
  usersService?: UsersService;
  writeOutbox?: (tx: Db, event: OutboxEventInput) => Promise<string>;
  now?: () => Date;
};

function toSrsCard(row: CardRow): SrsCard {
  return {
    id: row.id,
    userId: row.userId,
    deckId: row.deckId,
    targetItemType: row.targetItemType as TargetItemType,
    targetItemId: row.targetItemId,
    targetRevision: row.targetRevision,
    senseId: row.senseId,
    lexemeId: row.lexemeId,
    siblingGroupKey: row.siblingGroupKey,
    skillTemplate: row.skillTemplate as SkillTemplate,
    direction: row.direction as CardDirection,
    state: row.state as CardState,
    stability: row.stability,
    difficulty: row.difficulty,
    reps: row.reps,
    lapses: row.lapses,
    scheduledDays: row.scheduledDays,
    learningStep: row.learningStep,
    dueAt: row.dueAt.toISOString(),
    lastReviewAt: row.lastReviewAt ? row.lastReviewAt.toISOString() : null,
    buriedUntil: row.buriedUntil ? row.buriedUntil.toISOString() : null,
    suspended: row.suspended,
    schedulerId: row.schedulerId as SchedulerId,
    paramsHash: row.paramsHash,
    desiredRetention: row.desiredRetention,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toReviewLogEntry(row: ReviewLogRow): ReviewLogEntry {
  return {
    reviewId: row.reviewId,
    userId: row.userId,
    cardId: row.cardId,
    targetItemType: row.targetItemType as TargetItemType,
    targetItemId: row.targetItemId,
    targetRevision: row.targetRevision,
    reviewTime: row.reviewTime.toISOString(),
    dayCutoffOffsetMins: row.dayCutoffOffsetMins,
    timezone: row.timezone,
    rating: row.rating as ReviewRating,
    stateBefore: row.stateBefore as CardState,
    stateAfter: row.stateAfter as CardState,
    reviewType: row.reviewType as ReviewType,
    elapsedSeconds: row.elapsedSeconds,
    scheduledIntervalDays: row.scheduledIntervalDays,
    dBefore: row.dBefore,
    sBefore: row.sBefore,
    dAfter: row.dAfter,
    sAfter: row.sAfter,
    schedulerId: row.schedulerId as SchedulerId,
    paramsHash: row.paramsHash,
    skillTemplate: row.skillTemplate as SkillTemplate,
    direction: row.direction as CardDirection,
    durationMs: row.durationMs,
    answerGiven: row.answerGiven,
    correct: row.correct,
    hintUsed: row.hintUsed,
    clientId: row.clientId,
    createdAt: row.createdAt.toISOString(),
  };
}

function toMemorySnapshot(
  row: Pick<
    CardRow,
    | 'state'
    | 'stability'
    | 'difficulty'
    | 'reps'
    | 'lapses'
    | 'scheduledDays'
    | 'learningStep'
    | 'dueAt'
    | 'lastReviewAt'
  >,
): SrsMemorySnapshot {
  return {
    state: row.state as CardState,
    stability: row.stability,
    difficulty: row.difficulty,
    reps: row.reps,
    lapses: row.lapses,
    scheduledDays: row.scheduledDays,
    learningStep: row.learningStep,
    dueAt: row.dueAt,
    lastReviewAt: row.lastReviewAt,
  };
}

async function buildCardPreview(
  scheduler: SrsScheduler,
  snapshot: SrsMemorySnapshot,
  cardId: string,
  desiredRetention: number,
  asOf: Date,
): Promise<SrsCardPreview> {
  const previewMap = await scheduler.preview(snapshot, asOf, {
    cardId,
    desiredRetention,
  });
  const toPreviewItem = (outcome: SrsScheduleOutcome) => ({
    state: outcome.stateAfter,
    scheduledDays: outcome.scheduledIntervalDays,
    dueAt: outcome.next.dueAt.toISOString(),
    stability: outcome.sAfter,
    difficulty: outcome.dAfter,
  });
  return {
    again: toPreviewItem(previewMap[1]),
    hard: toPreviewItem(previewMap[2]),
    good: toPreviewItem(previewMap[3]),
    easy: toPreviewItem(previewMap[4]),
  };
}

function encodeTimeIdCursor(time: Date, id: string): string {
  return Buffer.from(JSON.stringify({ t: time.toISOString(), id }), 'utf8').toString('base64url');
}

function decodeTimeIdCursor(cursor: string): { time: Date; id: string } {
  try {
    const parsed = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8')) as {
      t?: unknown;
      id?: unknown;
    };
    if (typeof parsed.t !== 'string' || typeof parsed.id !== 'string') {
      throw new Error('Malformed cursor payload');
    }
    const time = new Date(parsed.t);
    if (Number.isNaN(time.getTime())) {
      throw new Error('Invalid cursor timestamp');
    }
    return { time, id: parsed.id };
  } catch {
    throw new ValidationError('Invalid pagination cursor');
  }
}

async function requireOwnedCard(
  repo: SrsRepository,
  db: Db,
  userId: string,
  cardId: string,
  options?: { forUpdate?: boolean },
): Promise<CardRow> {
  const card = await repo.findCardById(db, cardId, options);
  if (!card) {
    throw new NotFoundError('Card', cardId);
  }
  if (card.userId !== userId) {
    throw new ForbiddenError('You do not own this card');
  }
  return card;
}

/**
 * SRS domain service: FSRS-6 scheduling, direction-separated card creation,
 * next-day sibling burying, append-only review_log, and idempotent batch sync.
 */
export function createSrsService(deps: CreateSrsServiceDeps): SrsService {
  const emitOutbox = deps.writeOutbox ?? writeOutboxEvent;
  const nowFn = deps.now ?? (() => new Date());

  return {
    async createCard(userId, input) {
      const direction = input.direction ?? defaultDirectionForSkill(input.skillTemplate);
      const existing = await deps.repo.findCardByTuple(
        deps.db,
        userId,
        input.targetItemType,
        input.targetItemId,
        input.skillTemplate,
        direction,
      );
      if (existing) {
        throw new ConflictError(
          `Card already exists for ${input.targetItemType} (${input.targetItemId}) [${input.skillTemplate}/${direction}]`,
        );
      }

      if (input.id) {
        const byId = await deps.repo.findCardById(deps.db, input.id);
        if (byId) {
          if (byId.userId !== userId) {
            throw new ForbiddenError('Card ID belongs to another user');
          }
          throw new ConflictError(`Card (${input.id}) already exists`);
        }
      }

      const now = nowFn();
      const initial = deps.scheduler.newCardState(now);
      const cardId = input.id ?? createId();
      const resolvedSenseId =
        input.senseId !== undefined
          ? input.senseId
          : input.targetItemType === 'sense'
            ? input.targetItemId
            : null;

      return deps.db.transaction(async (tx) => {
        const created = await deps.repo.createCard(tx, {
          id: cardId,
          userId,
          deckId: input.deckId ?? null,
          targetItemType: input.targetItemType,
          targetItemId: input.targetItemId,
          targetRevision: input.targetRevision ? normalizeNfc(input.targetRevision) : null,
          senseId: resolvedSenseId,
          lexemeId: input.lexemeId ?? null,
          siblingGroupKey: input.siblingGroupKey ? normalizeNfc(input.siblingGroupKey) : null,
          skillTemplate: input.skillTemplate,
          direction,
          state: initial.state,
          stability: initial.stability,
          difficulty: initial.difficulty,
          reps: initial.reps,
          lapses: initial.lapses,
          scheduledDays: initial.scheduledDays,
          learningStep: initial.learningStep,
          dueAt: initial.dueAt,
          lastReviewAt: initial.lastReviewAt,
          buriedUntil: null,
          suspended: false,
          schedulerId: deps.scheduler.schedulerId,
          paramsHash: deps.scheduler.paramsHash,
          desiredRetention: input.desiredRetention,
        });

        await emitOutbox(tx, {
          eventType: 'srs.card_created',
          aggregateId: created.id,
          payload: {
            cardId: created.id,
            userId,
            targetItemType: created.targetItemType,
            targetItemId: created.targetItemId,
            skillTemplate: created.skillTemplate,
            direction: created.direction,
          },
        });

        return toSrsCard(created);
      });
    },

    async enrollTarget(userId, input) {
      const seenSpecs = new Set<string>();
      const normalizedTemplates: Array<{
        skillTemplate: SkillTemplate;
        direction: CardDirection;
      }> = [];
      for (const spec of input.templates) {
        const direction = spec.direction ?? defaultDirectionForSkill(spec.skillTemplate);
        const key = `${spec.skillTemplate}:${direction}`;
        if (!seenSpecs.has(key)) {
          seenSpecs.add(key);
          normalizedTemplates.push({ skillTemplate: spec.skillTemplate, direction });
        }
      }

      const now = nowFn();
      const resolvedSenseId =
        input.senseId !== undefined
          ? input.senseId
          : input.targetItemType === 'sense'
            ? input.targetItemId
            : null;

      return deps.db.transaction(async (tx) => {
        const resultCards: SrsCard[] = [];
        let createdCount = 0;

        for (const spec of normalizedTemplates) {
          const existing = await deps.repo.findCardByTuple(
            tx,
            userId,
            input.targetItemType,
            input.targetItemId,
            spec.skillTemplate,
            spec.direction,
          );
          if (existing) {
            resultCards.push(toSrsCard(existing));
            continue;
          }

          const initial = deps.scheduler.newCardState(now);
          const created = await deps.repo.createCard(tx, {
            id: createId(),
            userId,
            deckId: input.deckId ?? null,
            targetItemType: input.targetItemType,
            targetItemId: input.targetItemId,
            targetRevision: input.targetRevision ? normalizeNfc(input.targetRevision) : null,
            senseId: resolvedSenseId,
            lexemeId: input.lexemeId ?? null,
            siblingGroupKey: input.siblingGroupKey ? normalizeNfc(input.siblingGroupKey) : null,
            skillTemplate: spec.skillTemplate,
            direction: spec.direction,
            state: initial.state,
            stability: initial.stability,
            difficulty: initial.difficulty,
            reps: initial.reps,
            lapses: initial.lapses,
            scheduledDays: initial.scheduledDays,
            learningStep: initial.learningStep,
            dueAt: initial.dueAt,
            lastReviewAt: initial.lastReviewAt,
            buriedUntil: null,
            suspended: false,
            schedulerId: deps.scheduler.schedulerId,
            paramsHash: deps.scheduler.paramsHash,
            desiredRetention: input.desiredRetention,
          });
          resultCards.push(toSrsCard(created));
          createdCount++;
        }

        if (createdCount > 0) {
          await emitOutbox(tx, {
            eventType: 'srs.target_enrolled',
            aggregateId: input.targetItemId,
            payload: {
              userId,
              targetItemType: input.targetItemType,
              targetItemId: input.targetItemId,
              createdCount,
              cardIds: resultCards.map((c) => c.id),
            },
          });
        }

        return { cards: resultCards, createdCount };
      });
    },

    async listCards(userId, query) {
      const rows = await deps.repo.listCards(deps.db, userId, {
        deckId: query.deckId,
        targetItemType: query.targetItemType,
        targetItemId: query.targetItemId,
        skillTemplate: query.skillTemplate,
        direction: query.direction,
        state: query.state,
        cursor: query.cursor,
        limit: query.limit,
      });
      const hasMore = rows.length > query.limit;
      const pageRows = hasMore ? rows.slice(0, query.limit) : rows;
      const last = pageRows[pageRows.length - 1];
      return {
        items: pageRows.map(toSrsCard),
        nextCursor: hasMore && last ? last.id : null,
      };
    },

    async listDueCards(userId, query) {
      const asOf = query.asOf ? new Date(query.asOf) : nowFn();
      const decodedCursor = query.cursor ? decodeTimeIdCursor(query.cursor) : null;
      const rows = await deps.repo.listDueCards(deps.db, userId, {
        asOf,
        deckId: query.deckId,
        skillTemplate: query.skillTemplate,
        direction: query.direction,
        includeNew: query.includeNew,
        cursorDueAt: decodedCursor?.time,
        cursorId: decodedCursor?.id,
        limit: query.limit,
      });
      const hasMore = rows.length > query.limit;
      const pageRows = hasMore ? rows.slice(0, query.limit) : rows;
      const last = pageRows[pageRows.length - 1];
      return {
        items: pageRows.map(toSrsCard),
        nextCursor: hasMore && last ? encodeTimeIdCursor(last.dueAt, last.id) : null,
      };
    },

    async getCardDetail(userId, cardId, asOf = nowFn()) {
      const card = await requireOwnedCard(deps.repo, deps.db, userId, cardId);
      const snapshot = toMemorySnapshot(card);
      const [retrievability, preview] = await Promise.all([
        Promise.resolve(deps.scheduler.retrievability(snapshot, asOf)),
        buildCardPreview(deps.scheduler, snapshot, card.id, card.desiredRetention, asOf),
      ]);

      return {
        ...toSrsCard(card),
        retrievability,
        preview,
      };
    },

    async previewCard(card, asOf = nowFn()) {
      const snapshot = toMemorySnapshot({
        state: card.state,
        stability: card.stability,
        difficulty: card.difficulty,
        reps: card.reps,
        lapses: card.lapses,
        scheduledDays: card.scheduledDays,
        learningStep: card.learningStep,
        dueAt: new Date(card.dueAt),
        lastReviewAt: card.lastReviewAt ? new Date(card.lastReviewAt) : null,
      });
      return buildCardPreview(deps.scheduler, snapshot, card.id, card.desiredRetention, asOf);
    },

    async updateCard(userId, cardId, input) {
      await requireOwnedCard(deps.repo, deps.db, userId, cardId);
      return deps.db.transaction(async (tx) => {
        const updated = await deps.repo.updateCardMetadata(tx, cardId, {
          ...(input.suspended !== undefined ? { suspended: input.suspended } : {}),
          ...(input.desiredRetention !== undefined
            ? { desiredRetention: input.desiredRetention }
            : {}),
          ...(input.buriedUntil !== undefined
            ? { buriedUntil: input.buriedUntil ? new Date(input.buriedUntil) : null }
            : {}),
        });
        if (!updated) {
          throw new NotFoundError('Card', cardId);
        }
        await emitOutbox(tx, {
          eventType: 'srs.card_updated',
          aggregateId: cardId,
          payload: { cardId, userId },
        });
        return toSrsCard(updated);
      });
    },

    async deleteCard(userId, cardId) {
      await requireOwnedCard(deps.repo, deps.db, userId, cardId);
      await deps.db.transaction(async (tx) => {
        await deps.repo.softDeleteCard(tx, cardId);
        await emitOutbox(tx, {
          eventType: 'srs.card_deleted',
          aggregateId: cardId,
          payload: { cardId, userId },
        });
      });
    },

    async submitReviewBatch(userId, input) {
      let profileDefaults: { timezone: string; dayCutoffOffsetMins: number } | null = null;
      const needsDefaults = input.reviews.some(
        (r) => r.timezone === undefined || r.dayCutoffOffsetMins === undefined,
      );
      if (needsDefaults && deps.usersService) {
        const profile = await deps.usersService.getOrCreateProfile(userId, 'Learner');
        profileDefaults = {
          timezone: profile.timezone,
          dayCutoffOffsetMins: profile.dayCutoffOffsetMins,
        };
      }
      const defaultTimezone = profileDefaults?.timezone ?? 'UTC';
      const defaultCutoffMins = profileDefaults?.dayCutoffOffsetMins ?? 240;

      return deps.db.transaction(async (tx) => {
        const uniqueItemsById = new Map<string, (typeof input.reviews)[number]>();
        for (const item of input.reviews) {
          if (!uniqueItemsById.has(item.reviewId)) {
            uniqueItemsById.set(item.reviewId, item);
          }
        }
        const uniqueReviewIds = Array.from(uniqueItemsById.keys());
        const existingRows = await deps.repo.findReviewLogsByIds(tx, uniqueReviewIds);
        const existingById = new Map<string, ReviewLogRow>();
        for (const row of existingRows) {
          if (row.userId !== userId) {
            throw new ForbiddenError('Cannot access review owned by another user');
          }
          existingById.set(row.reviewId, row);
        }

        // Replay unique reviews chronologically so offline queues with multiple reviews
        // for the same card (or sibling group) converge identically to live reviewing.
        const chronologicalItems = Array.from(uniqueItemsById.values()).sort((a, b) => {
          const timeDiff = Date.parse(a.reviewTime) - Date.parse(b.reviewTime);
          if (timeDiff !== 0) {
            return timeDiff;
          }
          return a.reviewId.localeCompare(b.reviewId);
        });

        const resolvedById = new Map<
          string,
          { status: 'applied' | 'deduplicated'; review: ReviewLogEntry }
        >();
        const updatedCardsById = new Map<string, SrsCard>();
        const buriedSiblingIds = new Set<string>();
        const appliedReviewIds: string[] = [];

        for (const item of chronologicalItems) {
          const alreadyLogged = existingById.get(item.reviewId);
          if (alreadyLogged) {
            resolvedById.set(item.reviewId, {
              status: 'deduplicated',
              review: toReviewLogEntry(alreadyLogged),
            });
            continue;
          }

          const card = await requireOwnedCard(deps.repo, tx, userId, item.cardId, {
            forUpdate: true,
          });
          const reviewTime = new Date(item.reviewTime);
          const timezone = item.timezone ?? defaultTimezone;
          const dayCutoffOffsetMins = item.dayCutoffOffsetMins ?? defaultCutoffMins;
          const snapshot = toMemorySnapshot(card);

          let outcome: SrsScheduleOutcome;
          if (item.reviewType === 'cram') {
            const elapsedSeconds = card.lastReviewAt
              ? Math.max(0, Math.round((reviewTime.getTime() - card.lastReviewAt.getTime()) / 1000))
              : 0;
            outcome = {
              next: snapshot,
              stateBefore: snapshot.state,
              stateAfter: snapshot.state,
              dBefore: snapshot.difficulty,
              sBefore: snapshot.stability,
              dAfter: snapshot.difficulty,
              sAfter: snapshot.stability,
              elapsedDays: 0,
              elapsedSeconds,
              scheduledIntervalDays: snapshot.scheduledDays,
              schedulerId: deps.scheduler.schedulerId,
              paramsHash: deps.scheduler.paramsHash,
            };
          } else if (item.reviewType === 'reset') {
            const resetSnapshot = deps.scheduler.newCardState(reviewTime);
            const elapsedSeconds = card.lastReviewAt
              ? Math.max(0, Math.round((reviewTime.getTime() - card.lastReviewAt.getTime()) / 1000))
              : 0;
            outcome = {
              next: resetSnapshot,
              stateBefore: snapshot.state,
              stateAfter: resetSnapshot.state,
              dBefore: snapshot.difficulty,
              sBefore: snapshot.stability,
              dAfter: resetSnapshot.difficulty,
              sAfter: resetSnapshot.stability,
              elapsedDays: 0,
              elapsedSeconds,
              scheduledIntervalDays: 0,
              schedulerId: deps.scheduler.schedulerId,
              paramsHash: deps.scheduler.paramsHash,
            };
          } else {
            outcome = await deps.scheduler.scheduleReview(snapshot, item.rating, reviewTime, {
              cardId: card.id,
              desiredRetention: card.desiredRetention,
            });
          }

          // Insert review_log before mutating the card: if a concurrent retry won the race
          // on review_id, ON CONFLICT DO NOTHING guarantees the card is never updated twice.
          const { row: logRow, inserted } = await deps.repo.insertReviewLogIdempotent(tx, {
            reviewId: item.reviewId,
            userId,
            cardId: card.id,
            targetItemType: card.targetItemType,
            targetItemId: card.targetItemId,
            targetRevision: card.targetRevision,
            reviewTime,
            dayCutoffOffsetMins,
            timezone,
            rating: item.rating,
            stateBefore: outcome.stateBefore,
            stateAfter: outcome.stateAfter,
            reviewType: item.reviewType,
            elapsedSeconds: outcome.elapsedSeconds,
            scheduledIntervalDays: outcome.scheduledIntervalDays,
            dBefore: outcome.dBefore,
            sBefore: outcome.sBefore,
            dAfter: outcome.dAfter,
            sAfter: outcome.sAfter,
            schedulerId: outcome.schedulerId,
            paramsHash: outcome.paramsHash,
            skillTemplate: card.skillTemplate,
            direction: card.direction,
            durationMs: item.durationMs,
            answerGiven:
              item.answerGiven !== undefined && item.answerGiven !== null
                ? normalizeNfc(item.answerGiven)
                : null,
            correct: item.correct ?? null,
            hintUsed: item.hintUsed,
            clientId: item.clientId ?? null,
          });

          if (!inserted) {
            if (logRow.userId !== userId) {
              throw new ForbiddenError('Cannot access review owned by another user');
            }
            resolvedById.set(item.reviewId, {
              status: 'deduplicated',
              review: toReviewLogEntry(logRow),
            });
            continue;
          }

          appliedReviewIds.push(logRow.reviewId);
          resolvedById.set(item.reviewId, {
            status: 'applied',
            review: toReviewLogEntry(logRow),
          });

          if (item.reviewType !== 'cram') {
            const updatedCard = await deps.repo.updateCardState(tx, card.id, {
              state: outcome.next.state,
              stability: outcome.next.stability,
              difficulty: outcome.next.difficulty,
              reps: outcome.next.reps,
              lapses: outcome.next.lapses,
              scheduledDays: outcome.next.scheduledDays,
              learningStep: outcome.next.learningStep,
              dueAt: outcome.next.dueAt,
              lastReviewAt: outcome.next.lastReviewAt,
              buriedUntil: null,
            });
            if (!updatedCard) {
              throw new NotFoundError('Card', card.id);
            }
            updatedCardsById.set(updatedCard.id, toSrsCard(updatedCard));
            buriedSiblingIds.delete(updatedCard.id);
          }

          if (item.reviewType === 'scheduled') {
            const siblings = await deps.repo.findSiblingCards(tx, card);
            if (siblings.length > 0) {
              const buryUntil = nextStudyDayStart(reviewTime, timezone, dayCutoffOffsetMins);
              const candidateIds = siblings
                .filter((s) => !s.buriedUntil || s.buriedUntil.getTime() < buryUntil.getTime())
                .map((s) => s.id);
              const newlyBuriedIds = await deps.repo.buryCards(tx, candidateIds, buryUntil);
              for (const sibId of newlyBuriedIds) {
                buriedSiblingIds.add(sibId);
                const prevUpdated = updatedCardsById.get(sibId);
                if (prevUpdated) {
                  updatedCardsById.set(sibId, {
                    ...prevUpdated,
                    buriedUntil: buryUntil.toISOString(),
                  });
                }
              }
            }
          }
        }

        if (appliedReviewIds.length > 0) {
          await emitOutbox(tx, {
            eventType: 'srs.reviews_recorded',
            aggregateId: userId,
            payload: {
              userId,
              appliedCount: appliedReviewIds.length,
              reviewIds: appliedReviewIds,
              cardIds: Array.from(updatedCardsById.keys()),
            },
          });
        }

        const seenInResponse = new Set<string>();
        const results: ReviewBatchResultItem[] = [];
        let appliedCount = 0;
        let deduplicatedCount = 0;

        for (const item of input.reviews) {
          const resolved = resolvedById.get(item.reviewId);
          if (!resolved) {
            throw new Error(`Missing review resolution for ${item.reviewId}`);
          }
          const isDuplicateWithinPayload = seenInResponse.has(item.reviewId);
          seenInResponse.add(item.reviewId);
          const status = isDuplicateWithinPayload ? 'deduplicated' : resolved.status;
          if (status === 'applied') {
            appliedCount++;
          } else {
            deduplicatedCount++;
          }
          results.push({
            reviewId: item.reviewId,
            cardId: item.cardId,
            status,
            review: resolved.review,
          });
        }

        return {
          results,
          updatedCards: Array.from(updatedCardsById.values()),
          buriedSiblingIds: Array.from(buriedSiblingIds),
          appliedCount,
          deduplicatedCount,
        };
      });
    },

    async listReviewLogs(userId, query) {
      const decodedCursor = query.cursor ? decodeTimeIdCursor(query.cursor) : null;
      const rows = await deps.repo.listReviewLogs(deps.db, userId, {
        cardId: query.cardId,
        since: query.since ? new Date(query.since) : undefined,
        until: query.until ? new Date(query.until) : undefined,
        order: query.order,
        cursorTime: decodedCursor?.time,
        cursorId: decodedCursor?.id,
        limit: query.limit,
      });
      const hasMore = rows.length > query.limit;
      const pageRows = hasMore ? rows.slice(0, query.limit) : rows;
      const last = pageRows[pageRows.length - 1];
      return {
        items: pageRows.map(toReviewLogEntry),
        nextCursor: hasMore && last ? encodeTimeIdCursor(last.reviewTime, last.reviewId) : null,
      };
    },

    async exportReviewLogs(userId) {
      const rows = await deps.repo.listAllUserReviewLogs(deps.db, userId);
      return rows.map(toReviewLogEntry);
    },

    async getAllUserCards(userId) {
      const rows = await deps.repo.listAllUserCards(deps.db, userId);
      return rows.map(toSrsCard);
    },

    async getStats(userId, asOf = nowFn()) {
      const snapshot = await deps.repo.getStats(deps.db, userId, asOf);
      return {
        ...snapshot,
        optimizationReady: snapshot.scheduledReviews >= OPTIMIZATION_MIN_SCHEDULED_REVIEWS,
        optimizationThreshold: OPTIMIZATION_MIN_SCHEDULED_REVIEWS,
      };
    },
  };
}
