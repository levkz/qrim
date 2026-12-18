import { type OpenAPIHono, createRoute, z } from '@hono/zod-openapi';
import {
  CreatePatResponseSchema,
  CreatePatSchema,
  type OAuthProvider,
  OAuthProvidersResponseSchema,
  PatListResponseSchema,
  ProblemDetailsSchema,
} from '@qrim/shared';
import { UnauthorizedError } from '../../lib/errors';
import { createOpenApiRouter } from '../../lib/openapi';
import { type AppEnv, requireAuth, requireScope } from './middleware';
import type { IdentityService } from './service';

const IdParamSchema = z.object({
  id: z.string().uuid(),
});

const getOAuthProvidersRoute = createRoute({
  method: 'get',
  path: '/v1/auth/providers',
  tags: ['Identity'],
  summary: 'List enabled OAuth providers',
  responses: {
    200: {
      content: { 'application/json': { schema: OAuthProvidersResponseSchema } },
      description: 'Enabled OAuth providers configured on the server',
    },
  },
});

const listPatsRoute = createRoute({
  method: 'get',
  path: '/v1/me/tokens',
  tags: ['Identity'],
  summary: 'List personal access tokens for the authenticated user',
  middleware: [requireAuth(), requireScope('tokens:manage')] as const,
  responses: {
    200: {
      content: { 'application/json': { schema: PatListResponseSchema } },
      description: 'User personal access tokens (metadata only)',
    },
    401: {
      content: { 'application/problem+json': { schema: ProblemDetailsSchema } },
      description: 'Authentication required',
    },
    403: {
      content: { 'application/problem+json': { schema: ProblemDetailsSchema } },
      description: 'Token lacks required scope',
    },
  },
});

const createPatRoute = createRoute({
  method: 'post',
  path: '/v1/me/tokens',
  tags: ['Identity'],
  summary: 'Create a scoped personal access token (returns plaintext secret once)',
  middleware: [requireAuth(), requireScope('tokens:manage')] as const,
  request: {
    body: {
      content: { 'application/json': { schema: CreatePatSchema } },
    },
  },
  responses: {
    201: {
      content: { 'application/json': { schema: CreatePatResponseSchema } },
      description: 'Created personal access token',
    },
    401: {
      content: { 'application/problem+json': { schema: ProblemDetailsSchema } },
      description: 'Authentication required',
    },
    403: {
      content: { 'application/problem+json': { schema: ProblemDetailsSchema } },
      description: 'Token lacks required scope',
    },
    422: {
      content: { 'application/problem+json': { schema: ProblemDetailsSchema } },
      description: 'Validation failed',
    },
  },
});

const revokePatRoute = createRoute({
  method: 'delete',
  path: '/v1/me/tokens/{id}',
  tags: ['Identity'],
  summary: 'Revoke a personal access token',
  middleware: [requireAuth(), requireScope('tokens:manage')] as const,
  request: {
    params: IdParamSchema,
  },
  responses: {
    204: {
      description: 'Personal access token revoked',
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
      description: 'Personal access token not found',
    },
  },
});

export interface CreateIdentityRoutesOptions {
  identityService: IdentityService;
  oauthProviders?: OAuthProvider[] | undefined;
}

/**
 * Registers identity routes (`/v1/auth/providers`, `/v1/me/tokens*`).
 */
export function createIdentityRoutes(options: CreateIdentityRoutesOptions): OpenAPIHono<AppEnv> {
  const router = createOpenApiRouter<AppEnv>();
  const providers = options.oauthProviders ?? [];

  router.openapi(getOAuthProvidersRoute, (c) => {
    c.header('Cache-Control', 'public, max-age=60');
    return c.json({ providers }, 200);
  });

  router.openapi(listPatsRoute, async (c) => {
    const auth = c.get('auth');
    if (!auth) {
      throw new UnauthorizedError();
    }
    const items = await options.identityService.listPats(auth.user.id);
    return c.json({ items }, 200);
  });

  router.openapi(createPatRoute, async (c) => {
    const auth = c.get('auth');
    if (!auth) {
      throw new UnauthorizedError();
    }
    const body = c.req.valid('json');
    const created = await options.identityService.createPat(auth.user.id, body);
    return c.json(created, 201);
  });

  router.openapi(revokePatRoute, async (c) => {
    const auth = c.get('auth');
    if (!auth) {
      throw new UnauthorizedError();
    }
    const { id } = c.req.valid('param');
    await options.identityService.revokePat(auth.user.id, id);
    return c.body(null, 204);
  });

  return router;
}
