import { OpenAPIHono, createRoute, z } from '@hono/zod-openapi';
import {
  ConceptDetailSchema,
  CreateLanguageSchema,
  CreateLexemeSchema,
  LanguageSchema,
  LexemeWithDetailsSchema,
  LexiconSearchQuerySchema,
  ProblemDetailsSchema,
  SenseDetailSchema,
  SensePageSchema,
} from '@qrim/shared';
import { type AppEnv, requireAuth, requireScope } from '../identity';
import type { LexiconService } from './service';

const IdParamSchema = z.object({
  id: z.string().uuid(),
});

const listLanguagesRoute = createRoute({
  method: 'get',
  path: '/v1/lexicon/languages',
  tags: ['Lexicon'],
  summary: 'List supported lexicon languages and varieties',
  responses: {
    200: {
      content: {
        'application/json': {
          schema: z.object({ items: z.array(LanguageSchema) }),
        },
      },
      description: 'List of languages',
    },
  },
});

const createLanguageRoute = createRoute({
  method: 'post',
  path: '/v1/lexicon/languages',
  tags: ['Lexicon'],
  summary: 'Register a language, variety, and script',
  middleware: [requireAuth(), requireScope('lexicon:write')] as const,
  request: {
    body: {
      content: {
        'application/json': {
          schema: CreateLanguageSchema,
        },
      },
    },
  },
  responses: {
    201: {
      content: {
        'application/json': {
          schema: LanguageSchema,
        },
      },
      description: 'Created language',
    },
    401: {
      content: { 'application/problem+json': { schema: ProblemDetailsSchema } },
      description: 'Authentication required',
    },
    409: {
      content: { 'application/problem+json': { schema: ProblemDetailsSchema } },
      description: 'Language already exists',
    },
    422: {
      content: { 'application/problem+json': { schema: ProblemDetailsSchema } },
      description: 'Validation failed',
    },
  },
});

const searchSensesRoute = createRoute({
  method: 'get',
  path: '/v1/lexicon/senses',
  tags: ['Lexicon'],
  summary: 'Search lexicon senses with cursor pagination',
  request: {
    query: LexiconSearchQuerySchema,
  },
  responses: {
    200: {
      content: {
        'application/json': {
          schema: SensePageSchema,
        },
      },
      description: 'Paginated lexicon senses',
    },
  },
});

const getSenseDetailRoute = createRoute({
  method: 'get',
  path: '/v1/lexicon/senses/{id}',
  tags: ['Lexicon'],
  summary: 'Get a sense with lexeme, forms, concept synonyms, examples, and pronunciations',
  request: {
    params: IdParamSchema,
  },
  responses: {
    200: {
      content: {
        'application/json': {
          schema: SenseDetailSchema,
        },
      },
      description: 'Lexicon sense detail',
    },
    304: {
      description: 'Not Modified (ETag matched)',
    },
    404: {
      content: { 'application/problem+json': { schema: ProblemDetailsSchema } },
      description: 'Sense not found',
    },
  },
});

const createLexemeRoute = createRoute({
  method: 'post',
  path: '/v1/lexicon/lexemes',
  tags: ['Lexicon'],
  summary: 'Create a lexeme with forms, senses, examples, and pronunciations',
  middleware: [requireAuth(), requireScope('lexicon:write')] as const,
  request: {
    body: {
      content: {
        'application/json': {
          schema: CreateLexemeSchema,
        },
      },
    },
  },
  responses: {
    201: {
      content: {
        'application/json': {
          schema: LexemeWithDetailsSchema,
        },
      },
      description: 'Created lexeme',
    },
    401: {
      content: { 'application/problem+json': { schema: ProblemDetailsSchema } },
      description: 'Authentication required',
    },
    404: {
      content: { 'application/problem+json': { schema: ProblemDetailsSchema } },
      description: 'Language or concept not found',
    },
    422: {
      content: { 'application/problem+json': { schema: ProblemDetailsSchema } },
      description: 'Validation failed',
    },
  },
});

const getConceptDetailRoute = createRoute({
  method: 'get',
  path: '/v1/lexicon/concepts/{id}',
  tags: ['Lexicon'],
  summary: 'Get a concept and all linked senses across languages',
  request: {
    params: IdParamSchema,
  },
  responses: {
    200: {
      content: {
        'application/json': {
          schema: ConceptDetailSchema,
        },
      },
      description: 'Concept and linked senses',
    },
    404: {
      content: { 'application/problem+json': { schema: ProblemDetailsSchema } },
      description: 'Concept not found',
    },
  },
});

function computeEtag(payload: unknown): string {
  const hasher = new Bun.CryptoHasher('sha256');
  hasher.update(JSON.stringify(payload));
  return `"${hasher.digest('hex').slice(0, 16)}"`;
}

/**
 * Registers lexicon routes (`/v1/lexicon/*`).
 */
export function createLexiconRoutes(lexiconService: LexiconService): OpenAPIHono<AppEnv> {
  const router = new OpenAPIHono<AppEnv>();

  router.openapi(listLanguagesRoute, async (c) => {
    const items = await lexiconService.listLanguages();
    c.header('Cache-Control', 'public, max-age=60');
    return c.json({ items }, 200);
  });

  router.openapi(createLanguageRoute, async (c) => {
    const body = c.req.valid('json');
    const created = await lexiconService.createLanguage(body);
    return c.json(created, 201);
  });

  router.openapi(searchSensesRoute, async (c) => {
    const query = c.req.valid('query');
    const page = await lexiconService.searchSenses(query);
    return c.json(page, 200);
  });

  router.openapi(getSenseDetailRoute, async (c) => {
    const { id } = c.req.valid('param');
    const detail = await lexiconService.getSenseDetail(id);
    const etag = computeEtag(detail);

    c.header('ETag', etag);
    c.header('Cache-Control', 'public, max-age=60');

    if (c.req.header('if-none-match') === etag) {
      return c.body(null, 304);
    }

    return c.json(detail, 200);
  });

  router.openapi(createLexemeRoute, async (c) => {
    const body = c.req.valid('json');
    const created = await lexiconService.createLexeme(body);
    return c.json(created, 201);
  });

  router.openapi(getConceptDetailRoute, async (c) => {
    const { id } = c.req.valid('param');
    const detail = await lexiconService.getConceptDetail(id);
    return c.json(detail, 200);
  });

  return router;
}
