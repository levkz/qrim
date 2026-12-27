import { describe, expect, test } from 'bun:test';
import {
  EnrollSrsCardsResponseSchema,
  ProblemDetailsSchema,
  ReviewBatchResponseSchema,
  ReviewLogPageSchema,
  SrsCardDetailSchema,
  SrsCardPageSchema,
  SrsCardSchema,
  SrsStatsSchema,
  createId,
} from '@qrim/shared';
import { createApp } from '../../app';
import { createLogger } from '../../lib/logger';
import type { QrimAuth } from '../identity';
import { DEFAULT_CAPABILITIES } from '../system';
import { createFsrs6Scheduler } from './scheduler';
import { createSrsService } from './service';
import { makeFakeDb, makeFakeSrsRepo } from './test-helpers';

function makeTestApp() {
  const { repo } = makeFakeSrsRepo();
  const srsService = createSrsService({
    db: makeFakeDb(),
    repo,
    scheduler: createFsrs6Scheduler({ enableFuzz: false }),
    now: () => new Date('2026-12-17T09:00:00.000Z'),
  });

  const mockAuth = {
    api: {
      async getSession({ headers }: { headers: Headers }) {
        const token = headers.get('x-test-user');
        if (!token) {
          return null;
        }
        return {
          user: {
            id: token,
            email: `${token}@qrim.test`,
            name: token,
          },
          session: {
            id: `sess-${token}`,
            expiresAt: new Date('2026-12-31T00:00:00.000Z'),
          },
        };
      },
    },
    async handler() {
      return new Response('ok');
    },
  } as unknown as QrimAuth;

  return createApp({
    corsOrigin: 'http://localhost:3000',
    logger: createLogger('test'),
    capabilities: DEFAULT_CAPABILITIES,
    auth: mockAuth,
    srsService,
  });
}

describe('SRS HTTP routes', () => {
  test('rejects unauthenticated requests with 401 RFC 9457 Problem Details', async () => {
    const app = makeTestApp();
    const res = await app.request('/v1/srs/due');
    expect(res.status).toBe(401);
    expect(res.headers.get('content-type')).toContain('application/problem+json');
    const problem = ProblemDetailsSchema.parse(await res.json());
    expect(problem.code).toBe('UNAUTHORIZED');

    const batchRes = await app.request('/v1/reviews/batch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reviews: [] }),
    });
    expect(batchRes.status).toBe(401);
  });

  test('validates POST /v1/reviews/batch payloads with 422 Problem Details', async () => {
    const app = makeTestApp();
    const res = await app.request('/v1/reviews/batch', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-test-user': 'user-1',
      },
      body: JSON.stringify({
        reviews: [
          {
            reviewId: 'not-a-uuid',
            cardId: createId(),
            rating: 5,
            reviewTime: '2026-12-17T10:00:00.000Z',
          },
        ],
      }),
    });
    expect(res.status).toBe(422);
    expect(res.headers.get('content-type')).toContain('application/problem+json');
    const problem = ProblemDetailsSchema.parse(await res.json());
    expect(problem.code).toBe('VALIDATION_ERROR');
  });

  test('enrolls direction-separated cards, serves due queue, buries siblings, and handles idempotent POST /v1/reviews/batch', async () => {
    const app = makeTestApp();
    const senseId = createId();

    // 1. Enroll both directions
    const enrollRes = await app.request('/v1/srs/cards/enroll', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-test-user': 'user-1',
      },
      body: JSON.stringify({
        targetItemType: 'sense',
        targetItemId: senseId,
      }),
    });
    expect(enrollRes.status).toBe(200);
    const enrolled = EnrollSrsCardsResponseSchema.parse(await enrollRes.json());
    expect(enrolled.createdCount).toBe(2);
    expect(enrolled.cards).toHaveLength(2);

    // Duplicate single creation returns 409 Conflict
    const dupCardRes = await app.request('/v1/srs/cards', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-test-user': 'user-1',
      },
      body: JSON.stringify({
        targetItemType: 'sense',
        targetItemId: senseId,
        skillTemplate: 'receptive_recall',
      }),
    });
    expect(dupCardRes.status).toBe(409);

    const receptive = enrolled.cards.find((c) => c.skillTemplate === 'receptive_recall');
    const productive = enrolled.cards.find((c) => c.skillTemplate === 'productive_typed');
    expect(receptive).toBeDefined();
    expect(productive).toBeDefined();
    if (!receptive || !productive) return;

    // 2. Inspect card detail & 4-grade interval preview
    const detailRes = await app.request(`/v1/srs/cards/${receptive.id}`, {
      headers: { 'x-test-user': 'user-1' },
    });
    expect(detailRes.status).toBe(200);
    const detail = SrsCardDetailSchema.parse(await detailRes.json());
    expect(detail.retrievability).toBe(0);
    expect(detail.preview.easy.state).toBe('review');

    // Cross-user access is forbidden
    const forbiddenRes = await app.request(`/v1/srs/cards/${receptive.id}`, {
      headers: { 'x-test-user': 'user-2' },
    });
    expect(forbiddenRes.status).toBe(403);

    // 3. Submit review batch for receptive card
    const reviewId = createId();
    const batchPayload = {
      reviews: [
        {
          reviewId,
          cardId: receptive.id,
          rating: 4,
          reviewTime: '2026-12-17T12:00:00.000Z',
          reviewType: 'scheduled',
          durationMs: 1200,
          answerGiven: 'to eat',
          correct: true,
          hintUsed: false,
          clientId: 'web',
        },
      ],
    };

    const batchRes1 = await app.request('/v1/reviews/batch', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-test-user': 'user-1',
      },
      body: JSON.stringify(batchPayload),
    });
    expect(batchRes1.status).toBe(200);
    const batch1 = ReviewBatchResponseSchema.parse(await batchRes1.json());
    expect(batch1.appliedCount).toBe(1);
    expect(batch1.deduplicatedCount).toBe(0);
    expect(batch1.buriedSiblingIds).toEqual([productive.id]);
    expect(batch1.updatedCards[0]?.state).toBe('review');

    // 4. Retry exact same POST /v1/reviews/batch -> idempotent deduplication
    const batchRes2 = await app.request('/v1/reviews/batch', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-test-user': 'user-1',
      },
      body: JSON.stringify(batchPayload),
    });
    expect(batchRes2.status).toBe(200);
    const batch2 = ReviewBatchResponseSchema.parse(await batchRes2.json());
    expect(batch2.appliedCount).toBe(0);
    expect(batch2.deduplicatedCount).toBe(1);
    expect(batch2.results[0]?.status).toBe('deduplicated');
    expect(batch2.updatedCards).toHaveLength(0);

    // 5. GET /v1/srs/due excludes buried sibling on same day, includes it next day
    const dueSameDayRes = await app.request('/v1/srs/due?asOf=2026-12-17T20:00:00.000Z', {
      headers: { 'x-test-user': 'user-1' },
    });
    expect(dueSameDayRes.status).toBe(200);
    const dueSameDay = SrsCardPageSchema.parse(await dueSameDayRes.json());
    expect(dueSameDay.items).toHaveLength(0);

    const dueNextDayRes = await app.request('/v1/srs/due?asOf=2026-12-18T05:00:00.000Z', {
      headers: { 'x-test-user': 'user-1' },
    });
    expect(dueNextDayRes.status).toBe(200);
    const dueNextDay = SrsCardPageSchema.parse(await dueNextDayRes.json());
    expect(dueNextDay.items).toHaveLength(1);
    expect(dueNextDay.items[0]?.id).toBe(productive.id);

    // 6. Manual unbury / suspend via PATCH /v1/srs/cards/{id}
    const patchRes = await app.request(`/v1/srs/cards/${productive.id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'x-test-user': 'user-1',
      },
      body: JSON.stringify({ buriedUntil: null }),
    });
    expect(patchRes.status).toBe(200);
    const patched = SrsCardSchema.parse(await patchRes.json());
    expect(patched.buriedUntil).toBeNull();

    // 7. GET /v1/reviews & GET /v1/srs/stats
    const logsRes = await app.request('/v1/reviews', {
      headers: { 'x-test-user': 'user-1' },
    });
    expect(logsRes.status).toBe(200);
    const logs = ReviewLogPageSchema.parse(await logsRes.json());
    expect(logs.items).toHaveLength(1);
    expect(logs.items[0]?.reviewId).toBe(reviewId);

    const statsRes = await app.request('/v1/srs/stats?asOf=2026-12-17T20:00:00.000Z', {
      headers: { 'x-test-user': 'user-1' },
    });
    expect(statsRes.status).toBe(200);
    const stats = SrsStatsSchema.parse(await statsRes.json());
    expect(stats.totalCards).toBe(2);
    expect(stats.dueCards).toBe(1); // productive was manually unburied above!
    expect(stats.scheduledReviews).toBe(1);
    expect(stats.optimizationReady).toBe(false);
    expect(stats.optimizationThreshold).toBe(1000);
  });

  test('GET /v1/reviews/export exports review logs in CSV and JSONL formats with proper headers', async () => {
    const app = makeTestApp();

    // 401 unauth
    const unauth = await app.request('/v1/reviews/export');
    expect(unauth.status).toBe(401);

    // Enroll and submit a review first
    const senseId = createId();
    const createRes = await app.request('/v1/srs/cards', {
      method: 'POST',
      headers: { 'x-test-user': 'user-export', 'content-type': 'application/json' },
      body: JSON.stringify({
        targetItemType: 'sense',
        targetItemId: senseId,
        skillTemplate: 'receptive_recall',
      }),
    });
    expect(createRes.status).toBe(201);
    const createdCard = SrsCardSchema.parse(await createRes.json());

    const reviewRes = await app.request('/v1/reviews/batch', {
      method: 'POST',
      headers: { 'x-test-user': 'user-export', 'content-type': 'application/json' },
      body: JSON.stringify({
        reviews: [
          {
            reviewId: '11111111-1111-4111-8111-111111111111',
            cardId: createdCard.id,
            rating: 3,
            reviewTime: '2026-12-17T10:00:00.000Z',
          },
        ],
      }),
    });
    expect(reviewRes.status).toBe(200);

    // 200 CSV export
    const csvRes = await app.request('/v1/reviews/export?format=csv', {
      headers: { 'x-test-user': 'user-export' },
    });
    expect(csvRes.status).toBe(200);
    expect(csvRes.headers.get('content-type')).toContain('text/csv');
    expect(csvRes.headers.get('content-disposition')).toBe(
      'attachment; filename="review-logs.csv"',
    );
    const csvText = await csvRes.text();
    expect(csvText).toContain('reviewId,userId,cardId');
    expect(csvText).toContain('11111111-1111-4111-8111-111111111111');

    // 200 JSONL export
    const jsonlRes = await app.request('/v1/reviews/export?format=jsonl', {
      headers: { 'x-test-user': 'user-export' },
    });
    expect(jsonlRes.status).toBe(200);
    expect(jsonlRes.headers.get('content-type')).toContain('application/x-ndjson');
    expect(jsonlRes.headers.get('content-disposition')).toBe(
      'attachment; filename="review-logs.jsonl"',
    );
    const jsonlText = await jsonlRes.text();
    expect(jsonlText).toContain('"reviewId":"11111111-1111-4111-8111-111111111111"');
  });
});
