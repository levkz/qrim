import { type OpenAPIHono, createRoute, z } from '@hono/zod-openapi';
import {
  CreateLoadoutSchema,
  CursorQuerySchema,
  LoadoutDueQuerySchema,
  LoadoutDueResponseSchema,
  LoadoutPageSchema,
  LoadoutSchema,
  ProblemDetailsSchema,
  UpdateLoadoutSchema,
} from '@qrim/shared';
import { UnauthorizedError } from '../../lib/errors';
import { createOpenApiRouter } from '../../lib/openapi';
import { type AppEnv, requireAuth, requireScope } from '../identity';
import type { LoadoutsService } from './service';

const IdParamSchema = z.object({ id: z.string().uuid() });
const IdOrTodayParamSchema = z.object({ id: z.string().min(1).max(80) });

const listLoadoutsRoute = createRoute({
  method: 'get',
  path: '/v1/loadouts',
  tags: ['Loadouts'],
  summary: 'List saved training loadouts for the authenticated user',
  middleware: [requireAuth(), requireScope('loadouts:read')] as const,
  request: { query: CursorQuerySchema },
  responses: {
    200: {
      content: { 'application/json': { schema: LoadoutPageSchema } },
      description: 'Paginated user loadouts',
    },
    401: {
      content: { 'application/problem+json': { schema: ProblemDetailsSchema } },
      description: 'Authentication required',
    },
  },
});

const getTodayLoadoutRoute = createRoute({
  method: 'get',
  path: '/v1/loadouts/today',
  tags: ['Loadouts'],
  summary: 'Get the built-in Today auto-loadout configuration',
  middleware: [requireAuth(), requireScope('loadouts:read')] as const,
  responses: {
    200: {
      content: { 'application/json': { schema: LoadoutSchema } },
      description: 'Built-in Today auto-loadout',
    },
    401: {
      content: { 'application/problem+json': { schema: ProblemDetailsSchema } },
      description: 'Authentication required',
    },
  },
});

const createLoadoutRoute = createRoute({
  method: 'post',
  path: '/v1/loadouts',
  tags: ['Loadouts'],
  summary: 'Create a named training loadout preset',
  middleware: [requireAuth(), requireScope('loadouts:write')] as const,
  request: {
    body: {
      content: { 'application/json': { schema: CreateLoadoutSchema } },
    },
  },
  responses: {
    201: {
      content: { 'application/json': { schema: LoadoutSchema } },
      description: 'Created loadout',
    },
    401: {
      content: { 'application/problem+json': { schema: ProblemDetailsSchema } },
      description: 'Authentication required',
    },
    409: {
      content: { 'application/problem+json': { schema: ProblemDetailsSchema } },
      description: 'Duplicate loadout slug',
    },
    422: {
      content: { 'application/problem+json': { schema: ProblemDetailsSchema } },
      description: 'Validation error',
    },
  },
});

const getLoadoutRoute = createRoute({
  method: 'get',
  path: '/v1/loadouts/{id}',
  tags: ['Loadouts'],
  summary: 'Get a loadout by ID or slug',
  middleware: [requireAuth(), requireScope('loadouts:read')] as const,
  request: { params: IdOrTodayParamSchema },
  responses: {
    200: {
      content: { 'application/json': { schema: LoadoutSchema } },
      description: 'Loadout configuration',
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
      description: 'Loadout not found',
    },
  },
});

const updateLoadoutRoute = createRoute({
  method: 'patch',
  path: '/v1/loadouts/{id}',
  tags: ['Loadouts'],
  summary: 'Update a saved loadout',
  middleware: [requireAuth(), requireScope('loadouts:write')] as const,
  request: {
    params: IdParamSchema,
    body: {
      content: { 'application/json': { schema: UpdateLoadoutSchema } },
    },
  },
  responses: {
    200: {
      content: { 'application/json': { schema: LoadoutSchema } },
      description: 'Updated loadout',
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
      description: 'Loadout not found',
    },
    409: {
      content: { 'application/problem+json': { schema: ProblemDetailsSchema } },
      description: 'Duplicate loadout slug',
    },
    422: {
      content: { 'application/problem+json': { schema: ProblemDetailsSchema } },
      description: 'Validation error',
    },
  },
});

const deleteLoadoutRoute = createRoute({
  method: 'delete',
  path: '/v1/loadouts/{id}',
  tags: ['Loadouts'],
  summary: 'Delete a saved loadout',
  middleware: [requireAuth(), requireScope('loadouts:write')] as const,
  request: { params: IdParamSchema },
  responses: {
    204: { description: 'Loadout deleted' },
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
      description: 'Loadout not found',
    },
  },
});

const getLoadoutDueRoute = createRoute({
  method: 'get',
  path: '/v1/loadouts/{id}/due',
  tags: ['Loadouts'],
  summary: 'Assemble due SRS cards matching a loadout (use id="today" for the Today auto-loadout)',
  middleware: [requireAuth(), requireScope('loadouts:read')] as const,
  request: {
    params: IdOrTodayParamSchema,
    query: LoadoutDueQuerySchema,
  },
  responses: {
    200: {
      content: { 'application/json': { schema: LoadoutDueResponseSchema } },
      description: 'Resolved loadout and filtered due SRS cards',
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
      description: 'Loadout not found',
    },
  },
});

/** Registers OpenAPI 3.1 HTTP routes for the loadouts module. */
export function createLoadoutsRoutes(service: LoadoutsService): OpenAPIHono<AppEnv> {
  const router = createOpenApiRouter<AppEnv>();

  router.openapi(listLoadoutsRoute, async (c) => {
    const auth = c.get('auth');
    if (!auth) {
      throw new UnauthorizedError();
    }
    const query = c.req.valid('query');
    const page = await service.listLoadouts(auth.user.id, {
      limit: query.limit,
      ...(query.cursor !== undefined ? { cursor: query.cursor } : {}),
    });
    return c.json(page, 200);
  });

  router.openapi(getTodayLoadoutRoute, (c) => {
    const auth = c.get('auth');
    if (!auth) {
      throw new UnauthorizedError();
    }
    return c.json(service.getTodayLoadout(auth.user.id), 200);
  });

  router.openapi(createLoadoutRoute, async (c) => {
    const auth = c.get('auth');
    if (!auth) {
      throw new UnauthorizedError();
    }
    const body = c.req.valid('json');
    const created = await service.createLoadout(auth.user.id, body);
    return c.json(created, 201);
  });

  router.openapi(getLoadoutRoute, async (c) => {
    const auth = c.get('auth');
    if (!auth) {
      throw new UnauthorizedError();
    }
    const { id } = c.req.valid('param');
    const loadout = await service.getLoadout(auth.user.id, id);
    return c.json(loadout, 200);
  });

  router.openapi(updateLoadoutRoute, async (c) => {
    const auth = c.get('auth');
    if (!auth) {
      throw new UnauthorizedError();
    }
    const { id } = c.req.valid('param');
    const body = c.req.valid('json');
    const updated = await service.updateLoadout(auth.user.id, id, body);
    return c.json(updated, 200);
  });

  router.openapi(deleteLoadoutRoute, async (c) => {
    const auth = c.get('auth');
    if (!auth) {
      throw new UnauthorizedError();
    }
    const { id } = c.req.valid('param');
    await service.deleteLoadout(auth.user.id, id);
    return c.body(null, 204);
  });

  router.openapi(getLoadoutDueRoute, async (c) => {
    const auth = c.get('auth');
    if (!auth) {
      throw new UnauthorizedError();
    }
    const { id } = c.req.valid('param');
    const query = c.req.valid('query');
    const result = await service.getLoadoutDueCards(auth.user.id, id, query);
    return c.json(result, 200);
  });

  return router;
}
