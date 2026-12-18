import { OpenAPIHono, createRoute, z } from '@hono/zod-openapi';
import { type ServerCapabilities, ServerCapabilitiesSchema } from '@qrim/shared';

export const DEFAULT_CAPABILITIES: ServerCapabilities = {
  version: '0.1.0',
  apiVersion: 'v1',
  modules: ['system', 'identity', 'users', 'input', 'lexicon', 'decks', 'srs', 'loadouts'],
  aiModes: [],
  pluginApiVersion: '1.0',
  maxBatchReviews: 500,
};

const HealthResponseSchema = z
  .object({
    status: z.literal('ok'),
    timestamp: z.string().datetime(),
  })
  .openapi('HealthResponse');

const healthRoute = createRoute({
  method: 'get',
  path: '/v1/health',
  tags: ['System'],
  summary: 'Health check',
  responses: {
    200: {
      content: {
        'application/json': {
          schema: HealthResponseSchema,
        },
      },
      description: 'API server is healthy',
    },
  },
});

const capabilitiesRoute = createRoute({
  method: 'get',
  path: '/v1/capabilities',
  tags: ['System'],
  summary: 'Server capabilities',
  responses: {
    200: {
      content: {
        'application/json': {
          schema: ServerCapabilitiesSchema,
        },
      },
      description: 'Enabled server modules, limits, and feature flags',
    },
  },
});

/**
 * Registers public system endpoints (`/v1/health`, `/v1/capabilities`).
 */
export function createSystemRoutes(capabilities: ServerCapabilities): OpenAPIHono {
  const router = new OpenAPIHono();

  router.openapi(healthRoute, (c) => {
    return c.json(
      {
        status: 'ok' as const,
        timestamp: new Date().toISOString(),
      },
      200,
    );
  });

  router.openapi(capabilitiesRoute, (c) => {
    c.header('Cache-Control', 'public, max-age=60');
    return c.json(capabilities, 200);
  });

  return router;
}
