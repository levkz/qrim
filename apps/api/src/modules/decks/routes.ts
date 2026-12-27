import { OpenAPIHono, createRoute, z } from '@hono/zod-openapi';
import {
  CrdsImportRequestSchema,
  CrdsImportResponseSchema,
  CreateDeckCardSchema,
  CreateDeckSchema,
  CreateSmartTagSchema,
  CsvImportRequestSchema,
  CsvImportResponseSchema,
  CursorQuerySchema,
  DeckCardPageSchema,
  DeckCardSchema,
  DeckDetailSchema,
  DeckExportBundleSchema,
  DeckPageSchema,
  EnrollDeckRequestSchema,
  EnrollDeckResponseSchema,
  ProblemDetailsSchema,
  SmartTagSchema,
  UpdateDeckCardSchema,
  UpdateDeckSchema,
  deckExportBundleToCsv,
  deckExportBundleToMarkdown,
} from '@qrim/shared';
import { UnauthorizedError } from '../../lib/errors';
import { type AppEnv, requireAuth, requireScope } from '../identity';
import type { DecksService } from './service';

const IdParamSchema = z.object({ id: z.string().uuid() });
const CardParamsSchema = z.object({ id: z.string().uuid(), cardId: z.string().uuid() });
const SmartTagResponseSchema = SmartTagSchema.extend({
  parsedAst: z.record(z.string(), z.unknown()),
});

const listDecksRoute = createRoute({
  method: 'get',
  path: '/v1/decks',
  tags: ['Decks'],
  summary: 'List decks owned by the user or marked public',
  middleware: [requireAuth(), requireScope('decks:read')] as const,
  request: { query: CursorQuerySchema },
  responses: {
    200: {
      content: { 'application/json': { schema: DeckPageSchema } },
      description: 'Paginated decks',
    },
    401: {
      content: { 'application/problem+json': { schema: ProblemDetailsSchema } },
      description: 'Authentication required',
    },
  },
});

const createDeckRoute = createRoute({
  method: 'post',
  path: '/v1/decks',
  tags: ['Decks'],
  summary: 'Create a new deck',
  middleware: [requireAuth(), requireScope('decks:write')] as const,
  request: {
    body: { content: { 'application/json': { schema: CreateDeckSchema } } },
  },
  responses: {
    201: {
      content: { 'application/json': { schema: DeckDetailSchema } },
      description: 'Created deck',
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

const getDeckRoute = createRoute({
  method: 'get',
  path: '/v1/decks/{id}',
  tags: ['Decks'],
  summary: 'Get deck detail with materialized facets',
  middleware: [requireAuth(), requireScope('decks:read')] as const,
  request: { params: IdParamSchema },
  responses: {
    200: {
      content: { 'application/json': { schema: DeckDetailSchema } },
      description: 'Deck detail',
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
      description: 'Deck not found',
    },
  },
});

const updateDeckRoute = createRoute({
  method: 'patch',
  path: '/v1/decks/{id}',
  tags: ['Decks'],
  summary: 'Update deck metadata',
  middleware: [requireAuth(), requireScope('decks:write')] as const,
  request: {
    params: IdParamSchema,
    body: { content: { 'application/json': { schema: UpdateDeckSchema } } },
  },
  responses: {
    200: {
      content: { 'application/json': { schema: DeckDetailSchema } },
      description: 'Updated deck',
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
      description: 'Deck not found',
    },
  },
});

const deleteDeckRoute = createRoute({
  method: 'delete',
  path: '/v1/decks/{id}',
  tags: ['Decks'],
  summary: 'Soft-delete a deck',
  middleware: [requireAuth(), requireScope('decks:write')] as const,
  request: { params: IdParamSchema },
  responses: {
    204: { description: 'Deck deleted' },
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
      description: 'Deck not found',
    },
  },
});

const listDeckCardsRoute = createRoute({
  method: 'get',
  path: '/v1/decks/{id}/cards',
  tags: ['Decks'],
  summary: 'List cards in a deck (optionally filtered by a saved smart tag)',
  middleware: [requireAuth(), requireScope('decks:read')] as const,
  request: {
    params: IdParamSchema,
    query: CursorQuerySchema.extend({
      smartTagId: z.string().uuid().optional(),
    }),
  },
  responses: {
    200: {
      content: { 'application/json': { schema: DeckCardPageSchema } },
      description: 'Paginated deck cards',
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
      description: 'Deck or smart tag not found',
    },
  },
});

const addDeckCardRoute = createRoute({
  method: 'post',
  path: '/v1/decks/{id}/cards',
  tags: ['Decks'],
  summary: 'Add a card with typed facets to a deck',
  middleware: [requireAuth(), requireScope('decks:write')] as const,
  request: {
    params: IdParamSchema,
    body: { content: { 'application/json': { schema: CreateDeckCardSchema } } },
  },
  responses: {
    201: {
      content: { 'application/json': { schema: DeckCardSchema } },
      description: 'Created card',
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
      description: 'Deck not found',
    },
  },
});

const updateDeckCardRoute = createRoute({
  method: 'patch',
  path: '/v1/decks/{id}/cards/{cardId}',
  tags: ['Decks'],
  summary: 'Update a deck card and recompute deck facets',
  middleware: [requireAuth(), requireScope('decks:write')] as const,
  request: {
    params: CardParamsSchema,
    body: { content: { 'application/json': { schema: UpdateDeckCardSchema } } },
  },
  responses: {
    200: {
      content: { 'application/json': { schema: DeckCardSchema } },
      description: 'Updated card',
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
      description: 'Deck or card not found',
    },
  },
});

const deleteDeckCardRoute = createRoute({
  method: 'delete',
  path: '/v1/decks/{id}/cards/{cardId}',
  tags: ['Decks'],
  summary: 'Soft-delete a card from a deck and recompute facets',
  middleware: [requireAuth(), requireScope('decks:write')] as const,
  request: { params: CardParamsSchema },
  responses: {
    204: { description: 'Card deleted' },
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
      description: 'Deck or card not found',
    },
  },
});

const listSmartTagsRoute = createRoute({
  method: 'get',
  path: '/v1/smart-tags',
  tags: ['Decks'],
  summary: 'List saved smart tag queries for the authenticated user',
  middleware: [requireAuth(), requireScope('decks:read')] as const,
  responses: {
    200: {
      content: {
        'application/json': { schema: z.object({ items: z.array(SmartTagResponseSchema) }) },
      },
      description: 'Saved smart tags',
    },
    401: {
      content: { 'application/problem+json': { schema: ProblemDetailsSchema } },
      description: 'Authentication required',
    },
  },
});

const createSmartTagRoute = createRoute({
  method: 'post',
  path: '/v1/smart-tags',
  tags: ['Decks'],
  summary: 'Create a saved smart tag query',
  middleware: [requireAuth(), requireScope('decks:write')] as const,
  request: {
    body: { content: { 'application/json': { schema: CreateSmartTagSchema } } },
  },
  responses: {
    201: {
      content: { 'application/json': { schema: SmartTagResponseSchema } },
      description: 'Created smart tag',
    },
    401: {
      content: { 'application/problem+json': { schema: ProblemDetailsSchema } },
      description: 'Authentication required',
    },
    422: {
      content: { 'application/problem+json': { schema: ProblemDetailsSchema } },
      description: 'Invalid smart tag query',
    },
  },
});

const deleteSmartTagRoute = createRoute({
  method: 'delete',
  path: '/v1/smart-tags/{id}',
  tags: ['Decks'],
  summary: 'Delete a saved smart tag',
  middleware: [requireAuth(), requireScope('decks:write')] as const,
  request: { params: IdParamSchema },
  responses: {
    204: { description: 'Smart tag deleted' },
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
      description: 'Smart tag not found',
    },
  },
});

const importCrdsRoute = createRoute({
  method: 'post',
  path: '/v1/decks/import/crds',
  tags: ['Decks'],
  summary: 'Import a crds YAML deck with mang[er/ez] variant expansion',
  middleware: [requireAuth(), requireScope('decks:write')] as const,
  request: {
    body: { content: { 'application/json': { schema: CrdsImportRequestSchema } } },
  },
  responses: {
    201: {
      content: { 'application/json': { schema: CrdsImportResponseSchema } },
      description: 'Imported deck summary',
    },
    401: {
      content: { 'application/problem+json': { schema: ProblemDetailsSchema } },
      description: 'Authentication required',
    },
    422: {
      content: { 'application/problem+json': { schema: ProblemDetailsSchema } },
      description: 'Invalid crds YAML or schema',
    },
  },
});

const importCsvRoute = createRoute({
  method: 'post',
  path: '/v1/decks/import/csv',
  tags: ['Decks'],
  summary: 'Import a CSV deck with RFC 4180 parsing and variant expansion',
  middleware: [requireAuth(), requireScope('decks:write')] as const,
  request: {
    body: { content: { 'application/json': { schema: CsvImportRequestSchema } } },
  },
  responses: {
    201: {
      content: { 'application/json': { schema: CsvImportResponseSchema } },
      description: 'Imported CSV deck summary',
    },
    401: {
      content: { 'application/problem+json': { schema: ProblemDetailsSchema } },
      description: 'Authentication required',
    },
    422: {
      content: { 'application/problem+json': { schema: ProblemDetailsSchema } },
      description: 'Validation failed or invalid CSV syntax',
    },
  },
});

const ExportDeckQuerySchema = z.object({
  format: z.enum(['json', 'markdown', 'csv']).default('json'),
});

const exportDeckRoute = createRoute({
  method: 'get',
  path: '/v1/decks/{id}/export',
  tags: ['Decks'],
  summary: 'Export a deck as JSON bundle, Markdown table, or RFC 4180 CSV',
  middleware: [requireAuth(), requireScope('decks:read')] as const,
  request: {
    params: IdParamSchema,
    query: ExportDeckQuerySchema,
  },
  responses: {
    200: {
      content: {
        'application/json': { schema: DeckExportBundleSchema },
        'text/markdown': { schema: z.string() },
        'text/csv': { schema: z.string() },
      },
      description: 'Exported deck in requested format',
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
      description: 'Deck not found',
    },
    422: {
      content: { 'application/problem+json': { schema: ProblemDetailsSchema } },
      description: 'Validation failed',
    },
  },
});

const enrollDeckRoute = createRoute({
  method: 'post',
  path: '/v1/decks/{id}/enroll',
  tags: ['Decks'],
  summary: 'Idempotently enroll all active cards in a deck into SRS',
  middleware: [requireAuth(), requireScope('decks:write')] as const,
  request: {
    params: IdParamSchema,
    body: {
      content: { 'application/json': { schema: EnrollDeckRequestSchema } },
      required: false,
    },
  },
  responses: {
    200: {
      content: { 'application/json': { schema: EnrollDeckResponseSchema } },
      description: 'Enrollment summary',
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
      description: 'Deck not found',
    },
    422: {
      content: { 'application/problem+json': { schema: ProblemDetailsSchema } },
      description: 'Validation failed',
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
 * Registers deck, facet, smart tag, and crds import routes (`/v1/decks/*`, `/v1/smart-tags/*`).
 */
export function createDecksRoutes(decksService: DecksService): OpenAPIHono<AppEnv> {
  const router = new OpenAPIHono<AppEnv>();

  router.openapi(listDecksRoute, async (c) => {
    const userId = requireUserId(c);
    const { cursor, limit } = c.req.valid('query');
    const page = await decksService.listDecks(userId, {
      ...(cursor !== undefined ? { cursor } : {}),
      limit,
    });
    return c.json(page, 200);
  });

  router.openapi(createDeckRoute, async (c) => {
    const userId = requireUserId(c);
    const body = c.req.valid('json');
    const created = await decksService.createDeck(userId, body);
    return c.json(created, 201);
  });

  router.openapi(getDeckRoute, async (c) => {
    const userId = requireUserId(c);
    const { id } = c.req.valid('param');
    const detail = await decksService.getDeck(userId, id);
    return c.json(detail, 200);
  });

  router.openapi(updateDeckRoute, async (c) => {
    const userId = requireUserId(c);
    const { id } = c.req.valid('param');
    const body = c.req.valid('json');
    const updated = await decksService.updateDeck(userId, id, body);
    return c.json(updated, 200);
  });

  router.openapi(deleteDeckRoute, async (c) => {
    const userId = requireUserId(c);
    const { id } = c.req.valid('param');
    await decksService.deleteDeck(userId, id);
    return c.body(null, 204);
  });

  router.openapi(listDeckCardsRoute, async (c) => {
    const userId = requireUserId(c);
    const { id } = c.req.valid('param');
    const { cursor, limit, smartTagId } = c.req.valid('query');
    const page = await decksService.listDeckCards(userId, id, {
      ...(cursor !== undefined ? { cursor } : {}),
      limit,
      ...(smartTagId !== undefined ? { smartTagId } : {}),
    });
    return c.json(page, 200);
  });

  router.openapi(addDeckCardRoute, async (c) => {
    const userId = requireUserId(c);
    const { id } = c.req.valid('param');
    const body = c.req.valid('json');
    const card = await decksService.addCard(userId, id, body);
    return c.json(card, 201);
  });

  router.openapi(updateDeckCardRoute, async (c) => {
    const userId = requireUserId(c);
    const { id, cardId } = c.req.valid('param');
    const body = c.req.valid('json');
    const updated = await decksService.updateCard(userId, id, cardId, body);
    return c.json(updated, 200);
  });

  router.openapi(deleteDeckCardRoute, async (c) => {
    const userId = requireUserId(c);
    const { id, cardId } = c.req.valid('param');
    await decksService.deleteCard(userId, id, cardId);
    return c.body(null, 204);
  });

  router.openapi(listSmartTagsRoute, async (c) => {
    const userId = requireUserId(c);
    const items = await decksService.listSmartTags(userId);
    return c.json({ items }, 200);
  });

  router.openapi(createSmartTagRoute, async (c) => {
    const userId = requireUserId(c);
    const body = c.req.valid('json');
    const created = await decksService.createSmartTag(userId, body);
    return c.json(created, 201);
  });

  router.openapi(deleteSmartTagRoute, async (c) => {
    const userId = requireUserId(c);
    const { id } = c.req.valid('param');
    await decksService.deleteSmartTag(userId, id);
    return c.body(null, 204);
  });

  router.openapi(importCrdsRoute, async (c) => {
    const userId = requireUserId(c);
    const body = c.req.valid('json');
    const result = await decksService.importCrdsDeck(userId, body);
    return c.json(result, 201);
  });

  router.openapi(importCsvRoute, async (c) => {
    const userId = requireUserId(c);
    const body = c.req.valid('json');
    const result = await decksService.importCsvDeck(userId, body);
    return c.json(result, 201);
  });

  router.openapi(exportDeckRoute, async (c) => {
    const userId = requireUserId(c);
    const { id } = c.req.valid('param');
    const { format } = c.req.valid('query');
    const bundle = await decksService.exportDeck(userId, id);

    if (format === 'markdown') {
      const md = deckExportBundleToMarkdown(bundle);
      return c.text(md, 200, {
        'Content-Type': 'text/markdown; charset=utf-8',
        'Content-Disposition': `attachment; filename="deck-${id}.md"`,
      });
    }
    if (format === 'csv') {
      const csv = deckExportBundleToCsv(bundle);
      return c.text(csv, 200, {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="deck-${id}.csv"`,
      });
    }
    return c.json(bundle, 200);
  });

  router.openapi(enrollDeckRoute, async (c) => {
    const userId = requireUserId(c);
    const { id } = c.req.valid('param');
    const body = c.req.valid('json') ?? {};
    const result = await decksService.enrollDeck(userId, id, body);
    return c.json(result, 200);
  });

  return router;
}
