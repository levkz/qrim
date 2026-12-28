import { describe, expect, test } from 'bun:test';
import { createId } from '@qrim/shared';
import type { OutboxEventInput } from '../../db/outbox';
import { ForbiddenError, NotFoundError } from '../../lib/errors';
import type { UsersService } from '../users';
import { createFsrs6Scheduler } from './scheduler';
import { createSrsService } from './service';
import { makeFakeDb, makeFakeSrsRepo } from './test-helpers';

function makeFakeUsersService(timezone = 'Europe/Paris', dayCutoffOffsetMins = 240): UsersService {
  const nowIso = '2026-12-17T00:00:00.000Z';
  return {
    async getOrCreateProfile(userId, fallbackName) {
      return {
        userId,
        displayName: fallbackName,
        timezone,
        dayCutoffOffsetMins,
        nativeLanguages: ['en'],
        learningLanguages: ['fr'],
        createdAt: nowIso,
        updatedAt: nowIso,
      };
    },
    async updateProfile(userId, fallbackName) {
      return {
        userId,
        displayName: fallbackName,
        timezone,
        dayCutoffOffsetMins,
        nativeLanguages: ['en'],
        learningLanguages: ['fr'],
        createdAt: nowIso,
        updatedAt: nowIso,
      };
    },
    async exportAccount(user) {
      return {
        version: '1.0',
        exportedAt: nowIso,
        user,
        profile: {
          userId: user.id,
          displayName: user.name,
          timezone,
          dayCutoffOffsetMins,
          nativeLanguages: ['en'],
          learningLanguages: ['fr'],
          createdAt: nowIso,
          updatedAt: nowIso,
        },
        decks: [],
        smartTags: [],
        loadouts: [],
        srsCards: [],
        reviewLogs: [],
        annotations: [],
        userCourseChapters: [],
      };
    },
  };
}

describe('SrsService', () => {
  test('separates scheduling by direction and buries sibling cards until the next study day', async () => {
    const { repo, cardStore, reviewStore } = makeFakeSrsRepo();
    const outbox: OutboxEventInput[] = [];
    const service = createSrsService({
      db: makeFakeDb(outbox),
      repo,
      scheduler: createFsrs6Scheduler({ enableFuzz: false }),
      usersService: makeFakeUsersService('Europe/Paris', 240), // 04:00 CET = 03:00 UTC in Dec
      now: () => new Date('2026-12-17T09:00:00.000Z'),
      async writeOutbox(_tx, event) {
        outbox.push(event);
        return createId();
      },
    });

    const senseId = createId();
    const lexemeId = createId();

    const enrolled = await service.enrollTarget('user-1', {
      targetItemType: 'sense',
      targetItemId: senseId,
      lexemeId,
      desiredRetention: 0.9,
      templates: [
        { skillTemplate: 'receptive_recall', direction: 'l2_to_l1' },
        { skillTemplate: 'productive_typed', direction: 'l1_to_l2' },
      ],
    });
    expect(enrolled.createdCount).toBe(2);
    expect(enrolled.cards).toHaveLength(2);

    // Also add a third sibling card (cloze) linked to the same lexeme
    const clozeSibling = await service.createCard('user-1', {
      targetItemType: 'chunk',
      targetItemId: createId(),
      lexemeId,
      skillTemplate: 'cloze',
      desiredRetention: 0.9,
    });

    const receptive = enrolled.cards.find((c) => c.direction === 'l2_to_l1');
    const productive = enrolled.cards.find((c) => c.direction === 'l1_to_l2');
    expect(receptive).toBeDefined();
    expect(productive).toBeDefined();
    if (!receptive || !productive) return;

    // Review ONLY receptive card on 2026-12-17T10:00:00Z (11:00 CET)
    const reviewTime = '2026-12-17T10:00:00.000Z';
    const reviewId = createId();
    const batchResult = await service.submitReviewBatch('user-1', {
      reviews: [
        {
          reviewId,
          cardId: receptive.id,
          rating: 4, // Easy -> graduates immediately to Review state
          reviewTime,
          reviewType: 'scheduled',
          durationMs: 1850,
          answerGiven: 'to eat',
          correct: true,
          hintUsed: false,
          clientId: 'web-test',
        },
      ],
    });

    expect(batchResult.appliedCount).toBe(1);
    expect(batchResult.deduplicatedCount).toBe(0);
    expect(batchResult.buriedSiblingIds).toContain(productive.id);
    expect(batchResult.buriedSiblingIds).toContain(clozeSibling.id);
    expect(batchResult.buriedSiblingIds).not.toContain(receptive.id);

    // Receptive card FSRS state advanced; productive & cloze siblings kept independent state
    const updatedReceptive = cardStore.get(receptive.id);
    const untouchedProductive = cardStore.get(productive.id);
    const untouchedCloze = cardStore.get(clozeSibling.id);
    expect(updatedReceptive?.state).toBe('review');
    expect(updatedReceptive?.reps).toBe(1);
    expect(updatedReceptive?.stability).toBeGreaterThan(0);

    expect(untouchedProductive?.state).toBe('new');
    expect(untouchedProductive?.reps).toBe(0);
    expect(untouchedProductive?.stability).toBe(0);
    // Buried until next Europe/Paris 04:00 CET = 2026-12-18T03:00:00.000Z
    expect(untouchedProductive?.buriedUntil?.toISOString()).toBe('2026-12-18T03:00:00.000Z');
    expect(untouchedCloze?.buriedUntil?.toISOString()).toBe('2026-12-18T03:00:00.000Z');

    // Same study day (2026-12-18T02:59:59Z = 03:59:59 CET): siblings are NOT due
    const dueBeforeCutoff = await service.listDueCards('user-1', {
      includeNew: true,
      asOf: '2026-12-18T02:59:59.000Z',
      limit: 50,
    });
    expect(dueBeforeCutoff.items).toHaveLength(0);

    // Next study day (2026-12-18T03:00:00Z = 04:00:00 CET): buried siblings become due again!
    const dueAfterCutoff = await service.listDueCards('user-1', {
      includeNew: true,
      asOf: '2026-12-18T03:00:00.000Z',
      limit: 50,
    });
    expect(dueAfterCutoff.items.map((c) => c.id)).toEqual(
      expect.arrayContaining([productive.id, clozeSibling.id]),
    );
    expect(dueAfterCutoff.items.map((c) => c.id)).not.toContain(receptive.id);

    // Verify append-only review_log captured full FSRS-6 fields
    expect(reviewStore.size).toBe(1);
    const log = reviewStore.get(reviewId);
    expect(log?.stateBefore).toBe('new');
    expect(log?.stateAfter).toBe('review');
    expect(log?.sBefore).toBe(0);
    expect(log?.sAfter).toBeGreaterThan(0);
    expect(log?.timezone).toBe('Europe/Paris');
    expect(log?.dayCutoffOffsetMins).toBe(240);
    expect(log?.skillTemplate).toBe('receptive_recall');
    expect(log?.direction).toBe('l2_to_l1');
  });

  test('submitReviewBatch is idempotent across retries, overlapping batches, and duplicate items in one payload', async () => {
    const { repo, cardStore, reviewStore } = makeFakeSrsRepo();
    const service = createSrsService({
      db: makeFakeDb(),
      repo,
      scheduler: createFsrs6Scheduler({ enableFuzz: false }),
    });

    const card = await service.createCard('user-1', {
      targetItemType: 'deck_card',
      targetItemId: createId(),
      skillTemplate: 'receptive_recall',
      desiredRetention: 0.9,
    });

    const reviewId1 = createId();
    const reviewId2 = createId();
    const t1 = '2026-12-17T08:00:00.000Z';
    const t2 = '2026-12-17T08:10:00.000Z';

    // First call contains duplicate reviewId1 inside the same array
    const first = await service.submitReviewBatch('user-1', {
      reviews: [
        {
          reviewId: reviewId1,
          cardId: card.id,
          rating: 3,
          reviewTime: t1,
          reviewType: 'scheduled',
          durationMs: 900,
          hintUsed: false,
        },
        {
          reviewId: reviewId1,
          cardId: card.id,
          rating: 3,
          reviewTime: t1,
          reviewType: 'scheduled',
          durationMs: 900,
          hintUsed: false,
        },
      ],
    });
    expect(first.appliedCount).toBe(1);
    expect(first.deduplicatedCount).toBe(1);
    expect(first.results[0]?.status).toBe('applied');
    expect(first.results[1]?.status).toBe('deduplicated');
    expect(cardStore.get(card.id)?.reps).toBe(1);
    const stabilityAfterR1 = cardStore.get(card.id)?.stability;

    // Second call replays reviewId1 alongside new reviewId2 (overlapping offline flush retry)
    const second = await service.submitReviewBatch('user-1', {
      reviews: [
        {
          reviewId: reviewId1,
          cardId: card.id,
          rating: 3,
          reviewTime: t1,
          reviewType: 'scheduled',
          durationMs: 900,
          hintUsed: false,
        },
        {
          reviewId: reviewId2,
          cardId: card.id,
          rating: 3,
          reviewTime: t2,
          reviewType: 'scheduled',
          durationMs: 1100,
          hintUsed: false,
        },
      ],
    });
    expect(second.appliedCount).toBe(1);
    expect(second.deduplicatedCount).toBe(1);
    expect(second.results[0]?.status).toBe('deduplicated');
    expect(second.results[1]?.status).toBe('applied');
    expect(cardStore.get(card.id)?.reps).toBe(2);
    expect(cardStore.get(card.id)?.state).toBe('review');
    expect(reviewStore.size).toBe(2);

    // Exact retry of second batch -> 0 applied, 2 deduplicated, state untouched
    const third = await service.submitReviewBatch('user-1', {
      reviews: [
        {
          reviewId: reviewId1,
          cardId: card.id,
          rating: 3,
          reviewTime: t1,
          reviewType: 'scheduled',
          durationMs: 900,
          hintUsed: false,
        },
        {
          reviewId: reviewId2,
          cardId: card.id,
          rating: 3,
          reviewTime: t2,
          reviewType: 'scheduled',
          durationMs: 1100,
          hintUsed: false,
        },
      ],
    });
    expect(third.appliedCount).toBe(0);
    expect(third.deduplicatedCount).toBe(2);
    expect(cardStore.get(card.id)?.reps).toBe(2);
    expect(stabilityAfterR1).toBeGreaterThan(0);
  });

  test('cram reviews log to review_log without mutating card FSRS state or burying siblings, and card deletion preserves review_log', async () => {
    const { repo, cardStore, reviewStore } = makeFakeSrsRepo();
    const service = createSrsService({
      db: makeFakeDb(),
      repo,
      scheduler: createFsrs6Scheduler({ enableFuzz: false }),
    });

    const targetId = createId();
    const enrolled = await service.enrollTarget('user-1', {
      targetItemType: 'sense',
      targetItemId: targetId,
      desiredRetention: 0.9,
      templates: [
        { skillTemplate: 'receptive_recall', direction: 'l2_to_l1' },
        { skillTemplate: 'productive_typed', direction: 'l1_to_l2' },
      ],
    });
    const c1 = enrolled.cards[0];
    const c2 = enrolled.cards[1];
    expect(c1).toBeDefined();
    expect(c2).toBeDefined();
    if (!c1 || !c2) return;

    const cramRes = await service.submitReviewBatch('user-1', {
      reviews: [
        {
          reviewId: createId(),
          cardId: c1.id,
          rating: 3,
          reviewTime: '2026-12-17T10:00:00.000Z',
          reviewType: 'cram',
          durationMs: 500,
          hintUsed: false,
        },
      ],
    });

    expect(cramRes.appliedCount).toBe(1);
    expect(cramRes.buriedSiblingIds).toHaveLength(0);
    expect(cardStore.get(c1.id)?.state).toBe('new');
    expect(cardStore.get(c1.id)?.reps).toBe(0);
    expect(cardStore.get(c2.id)?.buriedUntil).toBeNull();
    expect(reviewStore.size).toBe(1);

    // Soft-delete card preserves append-only review_log
    await service.deleteCard('user-1', c1.id);
    expect(reviewStore.size).toBe(1);
    const logs = await service.listReviewLogs('user-1', { order: 'desc', limit: 50 });
    expect(logs.items).toHaveLength(1);
  });

  test('enforces ownership across cards and reviewIds', async () => {
    const { repo } = makeFakeSrsRepo();
    const service = createSrsService({
      db: makeFakeDb(),
      repo,
      scheduler: createFsrs6Scheduler({ enableFuzz: false }),
    });

    const card = await service.createCard('user-1', {
      targetItemType: 'sense',
      targetItemId: createId(),
      skillTemplate: 'receptive_recall',
      desiredRetention: 0.9,
    });

    const reviewId = createId();
    await service.submitReviewBatch('user-1', {
      reviews: [
        {
          reviewId,
          cardId: card.id,
          rating: 3,
          reviewTime: '2026-12-17T10:00:00.000Z',
          reviewType: 'scheduled',
          durationMs: 400,
          hintUsed: false,
        },
      ],
    });

    await expect(service.getCardDetail('user-2', card.id)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(
      service.submitReviewBatch('user-2', {
        reviews: [
          {
            reviewId: createId(),
            cardId: card.id,
            rating: 3,
            reviewTime: '2026-12-17T10:05:00.000Z',
            reviewType: 'scheduled',
            durationMs: 400,
            hintUsed: false,
          },
        ],
      }),
    ).rejects.toBeInstanceOf(ForbiddenError);

    // Another user trying to hijack an existing reviewId owned by user-1 is rejected
    const card2 = await service.createCard('user-2', {
      targetItemType: 'sense',
      targetItemId: createId(),
      skillTemplate: 'receptive_recall',
      desiredRetention: 0.9,
    });
    await expect(
      service.submitReviewBatch('user-2', {
        reviews: [
          {
            reviewId,
            cardId: card2.id,
            rating: 3,
            reviewTime: '2026-12-17T10:05:00.000Z',
            reviewType: 'scheduled',
            durationMs: 400,
            hintUsed: false,
          },
        ],
      }),
    ).rejects.toBeInstanceOf(ForbiddenError);

    await expect(
      service.getCardDetail('user-1', '01940000-0000-7000-8000-000000000999'),
    ).rejects.toBeInstanceOf(NotFoundError);
  });
});
