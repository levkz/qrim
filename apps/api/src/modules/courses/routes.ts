import { type OpenAPIHono, createRoute, z } from '@hono/zod-openapi';
import { CourseBundleUploadSchema, ProblemDetailsSchema } from '@qrim/shared';
import { UnauthorizedError } from '../../lib/errors';
import { createOpenApiRouter } from '../../lib/openapi';
import { type AppEnv, requireAuth } from '../identity';
import {
  CompiledCourseRevisionResponseSchema,
  CourseCompetenceResponseSchema,
  CourseLessonDetailSchema,
  CourseListPageSchema,
  CourseListQuerySchema,
  CourseTreeResponseSchema,
  LessonProgressResponseSchema,
  RecordLessonProgressSchema,
  TheoryNodeDetailSchema,
} from './schema';
import type { CoursesService } from './service';

const CourseParamSchema = z.object({
  slugOrId: z.string().trim().min(1).max(120),
});

const LessonParamsSchema = z.object({
  slugOrId: z.string().trim().min(1).max(120),
  lessonSlug: z.string().trim().min(1).max(160),
});

const TheoryParamsSchema = z.object({
  slugOrId: z.string().trim().min(1).max(120),
  theorySlug: z.string().trim().min(1).max(160),
});

function computeEtag(payload: unknown): string {
  const hasher = new Bun.CryptoHasher('sha256');
  hasher.update(JSON.stringify(payload));
  return `"${hasher.digest('hex').slice(0, 16)}"`;
}

function etagMatches(ifNoneMatchHeader: string | undefined, etag: string): boolean {
  if (!ifNoneMatchHeader) {
    return false;
  }
  const normalizedTarget = etag.replace(/^W\//, '');
  return ifNoneMatchHeader
    .split(',')
    .map((part) => part.trim())
    .some((candidate) => candidate === '*' || candidate.replace(/^W\//, '') === normalizedTarget);
}

const compileBundleRoute = createRoute({
  method: 'post',
  path: '/v1/courses/bundles',
  tags: ['Courses'],
  summary: 'Compile a JSON course bundle into an immutable revision and relational graph',
  middleware: [requireAuth()] as const,
  request: {
    body: {
      content: {
        'application/json': {
          schema: CourseBundleUploadSchema,
        },
      },
    },
  },
  responses: {
    201: {
      content: { 'application/json': { schema: CompiledCourseRevisionResponseSchema } },
      description: 'Compiled course revision',
    },
    401: {
      content: { 'application/problem+json': { schema: ProblemDetailsSchema } },
      description: 'Authentication required',
    },
    403: {
      content: { 'application/problem+json': { schema: ProblemDetailsSchema } },
      description: 'Forbidden (not course author)',
    },
    422: {
      content: { 'application/problem+json': { schema: ProblemDetailsSchema } },
      description: 'Course manifest, Markdown, or cross-reference validation failed',
    },
  },
});

const listCoursesRoute = createRoute({
  method: 'get',
  path: '/v1/courses',
  tags: ['Courses'],
  summary: 'List published courses with cursor pagination',
  request: {
    query: CourseListQuerySchema,
  },
  responses: {
    200: {
      content: { 'application/json': { schema: CourseListPageSchema } },
      description: 'Paginated course catalog',
    },
    304: {
      description: 'Not Modified (ETag matched)',
    },
  },
});

const getCourseTreeRoute = createRoute({
  method: 'get',
  path: '/v1/courses/{slugOrId}',
  tags: ['Courses'],
  summary: 'Get a course tree (units, lessons, theory nodes, can-dos, and active revision)',
  request: {
    params: CourseParamSchema,
  },
  responses: {
    200: {
      content: { 'application/json': { schema: CourseTreeResponseSchema } },
      description: 'Course tree',
    },
    304: {
      description: 'Not Modified (ETag matched)',
    },
    404: {
      content: { 'application/problem+json': { schema: ProblemDetailsSchema } },
      description: 'Course not found',
    },
  },
});

const getLessonDetailRoute = createRoute({
  method: 'get',
  path: '/v1/courses/{slugOrId}/lessons/{lessonSlug}',
  tags: ['Courses'],
  summary: 'Get a compiled lesson document and inline exercises enriched with theory summaries',
  request: {
    params: LessonParamsSchema,
  },
  responses: {
    200: {
      content: { 'application/json': { schema: CourseLessonDetailSchema } },
      description: 'Compiled lesson detail',
    },
    304: {
      description: 'Not Modified (ETag matched)',
    },
    404: {
      content: { 'application/problem+json': { schema: ProblemDetailsSchema } },
      description: 'Course or lesson not found',
    },
  },
});

const getTheoryDetailRoute = createRoute({
  method: 'get',
  path: '/v1/courses/{slugOrId}/theory/{theorySlug}',
  tags: ['Courses'],
  summary: 'Get a compiled theory node and back-referenced exercises that drill it',
  request: {
    params: TheoryParamsSchema,
  },
  responses: {
    200: {
      content: { 'application/json': { schema: TheoryNodeDetailSchema } },
      description: 'Compiled theory node detail',
    },
    304: {
      description: 'Not Modified (ETag matched)',
    },
    404: {
      content: { 'application/problem+json': { schema: ProblemDetailsSchema } },
      description: 'Course or theory node not found',
    },
  },
});

const recordLessonProgressRoute = createRoute({
  method: 'post',
  path: '/v1/courses/{slugOrId}/lessons/{lessonSlug}/progress',
  tags: ['Courses'],
  summary: 'Record lesson exercise attempts, walkthrough completion, and optional SRS enrollment',
  middleware: [requireAuth()] as const,
  request: {
    params: LessonParamsSchema,
    body: {
      content: {
        'application/json': {
          schema: RecordLessonProgressSchema,
        },
      },
    },
  },
  responses: {
    200: {
      content: { 'application/json': { schema: LessonProgressResponseSchema } },
      description: 'Updated lesson progress and competence status',
    },
    401: {
      content: { 'application/problem+json': { schema: ProblemDetailsSchema } },
      description: 'Authentication required',
    },
    404: {
      content: { 'application/problem+json': { schema: ProblemDetailsSchema } },
      description: 'Course or lesson not found',
    },
    422: {
      content: { 'application/problem+json': { schema: ProblemDetailsSchema } },
      description: 'Validation failed (e.g. unknown exercise IDs)',
    },
  },
});

const getCourseCompetenceRoute = createRoute({
  method: 'get',
  path: '/v1/courses/{slugOrId}/competence',
  tags: ['Courses'],
  summary: 'Evaluate deterministic CEFR lesson and can-do competence for the authenticated learner',
  middleware: [requireAuth()] as const,
  request: {
    params: CourseParamSchema,
  },
  responses: {
    200: {
      content: { 'application/json': { schema: CourseCompetenceResponseSchema } },
      description: 'Course lesson and can-do competence report',
    },
    401: {
      content: { 'application/problem+json': { schema: ProblemDetailsSchema } },
      description: 'Authentication required',
    },
    404: {
      content: { 'application/problem+json': { schema: ProblemDetailsSchema } },
      description: 'Course not found',
    },
  },
});

/**
 * Registers courses routes (`/v1/courses/*`).
 */
export function createCoursesRoutes(coursesService: CoursesService): OpenAPIHono<AppEnv> {
  const router = createOpenApiRouter<AppEnv>();

  router.openapi(compileBundleRoute, async (c) => {
    const auth = c.get('auth');
    if (!auth) {
      throw new UnauthorizedError();
    }
    const body = c.req.valid('json');
    const result = await coursesService.compileBundle(body, auth.user.id);
    return c.json(result, 201);
  });

  router.openapi(listCoursesRoute, async (c) => {
    const query = c.req.valid('query');
    const page = await coursesService.listCourses(query);
    const etag = computeEtag(page);

    c.header('ETag', etag);
    c.header('Cache-Control', 'public, max-age=60');

    if (etagMatches(c.req.header('if-none-match'), etag)) {
      return c.body(null, 304);
    }

    return c.json(page, 200);
  });

  router.openapi(getCourseTreeRoute, async (c) => {
    const { slugOrId } = c.req.valid('param');
    const tree = await coursesService.getCourseTree(slugOrId);
    const etag = computeEtag(tree);

    c.header('ETag', etag);
    c.header('Cache-Control', 'public, max-age=60');

    if (etagMatches(c.req.header('if-none-match'), etag)) {
      return c.body(null, 304);
    }

    return c.json(tree, 200);
  });

  router.openapi(getLessonDetailRoute, async (c) => {
    const { slugOrId, lessonSlug } = c.req.valid('param');
    const detail = await coursesService.getLessonDetail(slugOrId, lessonSlug);
    const etag = computeEtag(detail);

    c.header('ETag', etag);
    c.header('Cache-Control', 'public, max-age=60');

    if (etagMatches(c.req.header('if-none-match'), etag)) {
      return c.body(null, 304);
    }

    return c.json(detail, 200);
  });

  router.openapi(getTheoryDetailRoute, async (c) => {
    const { slugOrId, theorySlug } = c.req.valid('param');
    const detail = await coursesService.getTheoryDetail(slugOrId, theorySlug);
    const etag = computeEtag(detail);

    c.header('ETag', etag);
    c.header('Cache-Control', 'public, max-age=60');

    if (etagMatches(c.req.header('if-none-match'), etag)) {
      return c.body(null, 304);
    }

    return c.json(detail, 200);
  });

  router.openapi(recordLessonProgressRoute, async (c) => {
    const auth = c.get('auth');
    if (!auth) {
      throw new UnauthorizedError();
    }
    const { slugOrId, lessonSlug } = c.req.valid('param');
    const body = c.req.valid('json');
    const result = await coursesService.recordLessonProgress(
      auth.user.id,
      slugOrId,
      lessonSlug,
      body,
    );
    return c.json(result, 200);
  });

  router.openapi(getCourseCompetenceRoute, async (c) => {
    const auth = c.get('auth');
    if (!auth) {
      throw new UnauthorizedError();
    }
    const { slugOrId } = c.req.valid('param');
    const competence = await coursesService.getCourseCompetence(auth.user.id, slugOrId);
    return c.json(competence, 200);
  });

  return router;
}
