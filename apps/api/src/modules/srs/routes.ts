import { type OpenAPIHono, createRoute, z } from '@hono/zod-openapi';
import {
  CreateSrsCardSchema,
  EnrollSrsCardsResponseSchema,
  EnrollSrsCardsSchema,
  ProblemDetailsSchema,
  ReviewBatchResponseSchema,
  ReviewLogPageSchema,
  ReviewLogQuerySchema,
  SrsCardDetailSchema,
  SrsCardPageSchema,
  SrsCardSchema,
  SrsCardsQuerySchema,
  SrsDueQuerySchema,
  SrsStatsQuerySchema,
  SrsStatsSchema,
  SubmitReviewBatchSchema,
  UpdateSrsCardSchema,
  reviewLogsToCsv,
  reviewLogsToJsonl,
} from '@qrim/shared';
import { UnauthorizedError } from '../../lib/errors';
import { createOpenApiRouter } from '../../lib/openapi';
import { type AppEnv, requireAuth, requireScope } from '../identity';
import type { SrsService } from './service';

const IdParamSchema = z.object({ id: z.string().uuid() });
const AsOfQuerySchema = z.object({ asOf: z.string().datetime().optional() });

const listDueCardsRoute = createRoute({
  method: 'get',
  path: '/v1/srs/due',
  tags: ['SRS'],
  summary: 'List due SRS cards (excluding suspended cards and buried siblings)',
  middleware: [requireAuth(), requireScope('srs:read')] as const,
  request: { query: SrsDueQuerySchema },
  responses: {
    200: {
      content: { 'application/json': { schema: SrsCardPageSchema } },
      description: 'Paginated due SRS cards ordered by dueAt',
    },
    401: {
      content: { 'application/problem+json': { schema: ProblemDetailsSchema } },
      description: 'Authentication required',
    },
    422: {
      content: { 'application/problem+json': { schema: ProblemDetailsSchema } },
      description: 'Validation failed',
    },
  },
});

const listCardsRoute = createRoute({
  method: 'get',
  path: '/v1/srs/cards',
  tags: ['SRS'],
  summary: 'List SRS cards owned by the authenticated user',
  middleware: [requireAuth(), requireScope('srs:read')] as const,
  request: { query: SrsCardsQuerySchema },
  responses: {
    200: {
      content: { 'application/json': { schema: SrsCardPageSchema } },
      description: 'Paginated SRS cards',
    },
    401: {
      content: { 'application/problem+json': { schema: ProblemDetailsSchema } },
      description: 'Authentication required',
    },
  },
});

const createCardRoute = createRoute({
  method: 'post',
  path: '/v1/srs/cards',
  tags: ['SRS'],
  summary: 'Create a direction-separated SRS card with initial FSRS-6 state',
  middleware: [requireAuth(), requireScope('srs:write')] as const,
  request: {
    body: { content: { 'application/json': { schema: CreateSrsCardSchema } } },
  },
  responses: {
    201: {
      content: { 'application/json': { schema: SrsCardSchema } },
      description: 'Created SRS card',
    },
    401: {
      content: { 'application/problem+json': { schema: ProblemDetailsSchema } },
      description: 'Authentication required',
    },
    409: {
      content: { 'application/problem+json': { schema: ProblemDetailsSchema } },
      description: 'Card already exists for target item, skill template, and direction',
    },
    422: {
      content: { 'application/problem+json': { schema: ProblemDetailsSchema } },
      description: 'Validation failed',
    },
  },
});

const enrollTargetRoute = createRoute({
  method: 'post',
  path: '/v1/srs/cards/enroll',
  tags: ['SRS'],
  summary: 'Idempotently enroll a target item into direction-separated SRS cards',
  middleware: [requireAuth(), requireScope('srs:write')] as const,
  request: {
    body: { content: { 'application/json': { schema: EnrollSrsCardsSchema } } },
  },
  responses: {
    200: {
      content: { 'application/json': { schema: EnrollSrsCardsResponseSchema } },
      description: 'Existing and newly enrolled direction-separated SRS cards',
    },
    401: {
      content: { 'application/problem+json': { schema: ProblemDetailsSchema } },
      description: 'Authentication required',
    },
    422: {
      content: { 'application/problem+json': { schema: ProblemDetailsSchema } },
      description: 'Validation failed',
    },
  },
});

const getCardDetailRoute = createRoute({
  method: 'get',
  path: '/v1/srs/cards/{id}',
  tags: ['SRS'],
  summary: 'Get an SRS card with current FSRS-6 retrievability and 4-grade interval preview',
  middleware: [requireAuth(), requireScope('srs:read')] as const,
  request: {
    params: IdParamSchema,
    query: AsOfQuerySchema,
  },
  responses: {
    200: {
      content: { 'application/json': { schema: SrsCardDetailSchema } },
      description: 'SRS card detail and interval preview',
    },
    401: {
      content: { 'application/problem+json': { schema: ProblemDetailsSchema } },
      description: 'Authentication required',
    },
    403: {
      content: { 'application/problem+json': { schema: ProblemDetailsSchema } },
      description: 'Forbidden',
    },
    404: {
      content: { 'application/problem+json': { schema: ProblemDetailsSchema } },
      description: 'Card not found',
    },
  },
});

const updateCardRoute = createRoute({
  method: 'patch',
  path: '/v1/srs/cards/{id}',
  tags: ['SRS'],
  summary: 'Update SRS card settings (suspend, desired retention, or manual unbury)',
  middleware: [requireAuth(), requireScope('srs:write')] as const,
  request: {
    params: IdParamSchema,
    body: { content: { 'application/json': { schema: UpdateSrsCardSchema } } },
  },
  responses: {
    200: {
      content: { 'application/json': { schema: SrsCardSchema } },
      description: 'Updated SRS card',
    },
    401: {
      content: { 'application/problem+json': { schema: ProblemDetailsSchema } },
      description: 'Authentication required',
    },
    403: {
      content: { 'application/problem+json': { schema: ProblemDetailsSchema } },
      description: 'Forbidden',
    },
    404: {
      content: { 'application/problem+json': { schema: ProblemDetailsSchema } },
      description: 'Card not found',
    },
  },
});

const deleteCardRoute = createRoute({
  method: 'delete',
  path: '/v1/srs/cards/{id}',
  tags: ['SRS'],
  summary: 'Soft-delete an SRS card (preserving append-only review_log history)',
  middleware: [requireAuth(), requireScope('srs:write')] as const,
  request: { params: IdParamSchema },
  responses: {
    204: { description: 'Card soft-deleted' },
    401: {
      content: { 'application/problem+json': { schema: ProblemDetailsSchema } },
      description: 'Authentication required',
    },
    403: {
      content: { 'application/problem+json': { schema: ProblemDetailsSchema } },
      description: 'Forbidden',
    },
    404: {
      content: { 'application/problem+json': { schema: ProblemDetailsSchema } },
      description: 'Card not found',
    },
  },
});

const submitReviewBatchRoute = createRoute({
  method: 'post',
  path: '/v1/reviews/batch',
  tags: ['SRS'],
  summary:
    'Submit offline or live SRS reviews idempotently with FSRS-6 scheduling and sibling burying',
  middleware: [requireAuth(), requireScope('srs:write')] as const,
  request: {
    body: { content: { 'application/json': { schema: SubmitReviewBatchSchema } } },
  },
  responses: {
    200: {
      content: { 'application/json': { schema: ReviewBatchResponseSchema } },
      description:
        'Batch review results with deduplication status, updated cards, and buried siblings',
    },
    401: {
      content: { 'application/problem+json': { schema: ProblemDetailsSchema } },
      description: 'Authentication required',
    },
    403: {
      content: { 'application/problem+json': { schema: ProblemDetailsSchema } },
      description: 'Forbidden',
    },
    404: {
      content: { 'application/problem+json': { schema: ProblemDetailsSchema } },
      description: 'Card not found',
    },
    422: {
      content: { 'application/problem+json': { schema: ProblemDetailsSchema } },
      description: 'Validation failed',
    },
  },
});

const listReviewLogsRoute = createRoute({
  method: 'get',
  path: '/v1/reviews',
  tags: ['SRS'],
  summary: 'List append-only review_log history for the authenticated user',
  middleware: [requireAuth(), requireScope('srs:read')] as const,
  request: { query: ReviewLogQuerySchema },
  responses: {
    200: {
      content: { 'application/json': { schema: ReviewLogPageSchema } },
      description: 'Paginated append-only review log entries',
    },
    401: {
      content: { 'application/problem+json': { schema: ProblemDetailsSchema } },
      description: 'Authentication required',
    },
    422: {
      content: { 'application/problem+json': { schema: ProblemDetailsSchema } },
      description: 'Validation failed',
    },
  },
});

const ExportReviewsQuerySchema = z.object({
  format: z.enum(['jsonl', 'csv']).default('jsonl'),
});

const exportReviewsRoute = createRoute({
  method: 'get',
  path: '/v1/reviews/export',
  tags: ['SRS'],
  summary: 'Export immutable review logs in JSONL or CSV format',
  middleware: [requireAuth(), requireScope('srs:read')] as const,
  request: { query: ExportReviewsQuerySchema },
  responses: {
    200: {
      content: {
        'application/x-ndjson': { schema: z.string() },
        'text/csv': { schema: z.string() },
      },
      description: 'Exported review logs',
    },
    401: {
      content: { 'application/problem+json': { schema: ProblemDetailsSchema } },
      description: 'Authentication required',
    },
    422: {
      content: { 'application/problem+json': { schema: ProblemDetailsSchema } },
      description: 'Validation failed',
    },
  },
});

const getSrsStatsRoute = createRoute({
  method: 'get',
  path: '/v1/srs/stats',
  tags: ['SRS'],
  summary: 'Get SRS queue counts, review totals, and FSRS-6 parameter optimization readiness',
  middleware: [requireAuth(), requireScope('srs:read')] as const,
  request: { query: SrsStatsQuerySchema },
  responses: {
    200: {
      content: { 'application/json': { schema: SrsStatsSchema } },
      description: 'SRS user statistics',
    },
    401: {
      content: { 'application/problem+json': { schema: ProblemDetailsSchema } },
      description: 'Authentication required',
    },
  },
});

function requireUserId(c: { get: (key: 'auth') => AppEnv['Variables']['auth'] }): string {
  const auth = c.get('auth');
  if (!auth) {
    throw new UnauthorizedError();
  }
  return auth.user.id;
}

/**
 * Registers SRS card, due-queue, review batch, and review_log routes (`/v1/srs/*`, `/v1/reviews*`).
 */
export function createSrsRoutes(srsService: SrsService): OpenAPIHono<AppEnv> {
  const router = createOpenApiRouter<AppEnv>();

  router.openapi(listDueCardsRoute, async (c) => {
    const userId = requireUserId(c);
    const query = c.req.valid('query');
    const page = await srsService.listDueCards(userId, query);
    return c.json(page, 200);
  });

  router.openapi(listCardsRoute, async (c) => {
    const userId = requireUserId(c);
    const query = c.req.valid('query');
    const page = await srsService.listCards(userId, query);
    return c.json(page, 200);
  });

  router.openapi(enrollTargetRoute, async (c) => {
    const userId = requireUserId(c);
    const body = c.req.valid('json');
    const result = await srsService.enrollTarget(userId, body);
    return c.json(result, 200);
  });

  router.openapi(createCardRoute, async (c) => {
    const userId = requireUserId(c);
    const body = c.req.valid('json');
    const created = await srsService.createCard(userId, body);
    return c.json(created, 201);
  });

  router.openapi(getCardDetailRoute, async (c) => {
    const userId = requireUserId(c);
    const { id } = c.req.valid('param');
    const { asOf } = c.req.valid('query');
    const detail = await srsService.getCardDetail(userId, id, asOf ? new Date(asOf) : undefined);
    return c.json(detail, 200);
  });

  router.openapi(updateCardRoute, async (c) => {
    const userId = requireUserId(c);
    const { id } = c.req.valid('param');
    const body = c.req.valid('json');
    const updated = await srsService.updateCard(userId, id, body);
    return c.json(updated, 200);
  });

  router.openapi(deleteCardRoute, async (c) => {
    const userId = requireUserId(c);
    const { id } = c.req.valid('param');
    await srsService.deleteCard(userId, id);
    return c.body(null, 204);
  });

  router.openapi(submitReviewBatchRoute, async (c) => {
    const userId = requireUserId(c);
    const body = c.req.valid('json');
    const result = await srsService.submitReviewBatch(userId, body);
    return c.json(result, 200);
  });

  router.openapi(listReviewLogsRoute, async (c) => {
    const userId = requireUserId(c);
    const query = c.req.valid('query');
    const page = await srsService.listReviewLogs(userId, query);
    return c.json(page, 200);
  });

  router.openapi(exportReviewsRoute, async (c) => {
    const userId = requireUserId(c);
    const { format } = c.req.valid('query');
    const logs = await srsService.exportReviewLogs(userId);

    if (format === 'csv') {
      const csv = reviewLogsToCsv(logs);
      return c.text(csv, 200, {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': 'attachment; filename="review-logs.csv"',
      });
    }

    const jsonl = reviewLogsToJsonl(logs);
    return c.text(jsonl, 200, {
      'Content-Type': 'application/x-ndjson; charset=utf-8',
      'Content-Disposition': 'attachment; filename="review-logs.jsonl"',
    });
  });

  router.openapi(getSrsStatsRoute, async (c) => {
    const userId = requireUserId(c);
    const { asOf } = c.req.valid('query');
    const stats = await srsService.getStats(userId, asOf ? new Date(asOf) : undefined);
    return c.json(stats, 200);
  });

  return router;
}
