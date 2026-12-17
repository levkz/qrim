import { OpenAPIHono, createRoute } from '@hono/zod-openapi';
import { InputMappingQuerySchema, InputMappingResponseSchema } from '@qrim/shared';
import type { AppEnv } from '../identity';
import type { InputService } from './service';

const getInputMappingsRoute = createRoute({
  method: 'get',
  path: '/v1/input-mappings',
  tags: ['Input'],
  summary: 'Resolve layered compose trigger mappings for a language',
  request: {
    query: InputMappingQuerySchema,
  },
  responses: {
    200: {
      content: {
        'application/json': {
          schema: InputMappingResponseSchema,
        },
      },
      description: 'Resolved compose trigger rules and ordered pairs',
    },
    304: {
      description: 'Not Modified (ETag matched)',
    },
  },
});

function computeEtag(payload: unknown): string {
  const hasher = new Bun.CryptoHasher('sha256');
  hasher.update(JSON.stringify(payload));
  return `"${hasher.digest('hex').slice(0, 16)}"`;
}

/**
 * Registers input mapping routes (`/v1/input-mappings`).
 */
export function createInputRoutes(inputService: InputService): OpenAPIHono<AppEnv> {
  const router = new OpenAPIHono<AppEnv>();

  router.openapi(getInputMappingsRoute, (c) => {
    const { language } = c.req.valid('query');
    const result = inputService.getMappings(language);
    const etag = computeEtag(result);

    c.header('ETag', etag);
    c.header('Cache-Control', 'public, max-age=300');

    if (c.req.header('if-none-match') === etag) {
      return c.body(null, 304);
    }

    return c.json(result, 200);
  });

  return router;
}
