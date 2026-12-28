import { type OpenAPIHono, createRoute } from '@hono/zod-openapi';
import {
  AnnotationListQuerySchema,
  AnnotationPageSchema,
  AnnotationSchema,
  BacklinksQuerySchema,
  CreateAnnotationSchema,
  CreateUserCourseChapterSchema,
  ProblemDetailsSchema,
  UpdateAnnotationSchema,
  UpdateUserCourseChapterSchema,
  UserCourseChapterListSchema,
  UserCourseChapterSchema,
} from '@qrim/shared';
import { UnauthorizedError } from '../../lib/errors';
import { createOpenApiRouter } from '../../lib/openapi';
import { type AppEnv, requireAuth } from '../identity';
import { AnnotationIdParamSchema, CourseChapterParamsSchema, CourseIdParamSchema } from './schema';
import type { AnnotationsService } from './service';

const listAnnotationsRoute = createRoute({
  method: 'get',
  path: '/v1/annotations',
  tags: ['Annotations'],
  summary: 'List authenticated user annotations filtered by target or kind',
  middleware: [requireAuth()] as const,
  request: {
    query: AnnotationListQuerySchema,
  },
  responses: {
    200: {
      content: { 'application/json': { schema: AnnotationPageSchema } },
      description: 'Paginated annotations',
    },
    401: {
      content: { 'application/problem+json': { schema: ProblemDetailsSchema } },
      description: 'Authentication required',
    },
    422: {
      content: { 'application/problem+json': { schema: ProblemDetailsSchema } },
      description: 'Invalid query parameters',
    },
  },
});

const listBacklinksRoute = createRoute({
  method: 'get',
  path: '/v1/annotations/backlinks',
  tags: ['Annotations'],
  summary: 'List personal annotations that link to the specified target',
  middleware: [requireAuth()] as const,
  request: {
    query: BacklinksQuerySchema,
  },
  responses: {
    200: {
      content: { 'application/json': { schema: AnnotationPageSchema } },
      description: 'Paginated backlink annotations',
    },
    401: {
      content: { 'application/problem+json': { schema: ProblemDetailsSchema } },
      description: 'Authentication required',
    },
    422: {
      content: { 'application/problem+json': { schema: ProblemDetailsSchema } },
      description: 'Invalid query parameters',
    },
  },
});

const createAnnotationRoute = createRoute({
  method: 'post',
  path: '/v1/annotations',
  tags: ['Annotations'],
  summary: 'Create a bookmark, highlight, or side-by-side personal note',
  middleware: [requireAuth()] as const,
  request: {
    body: {
      content: {
        'application/json': {
          schema: CreateAnnotationSchema,
        },
      },
    },
  },
  responses: {
    201: {
      content: { 'application/json': { schema: AnnotationSchema } },
      description: 'Created annotation',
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

const updateAnnotationRoute = createRoute({
  method: 'patch',
  path: '/v1/annotations/{id}',
  tags: ['Annotations'],
  summary: 'Update an annotation anchor, noteMarkdown, or outboundLinks',
  middleware: [requireAuth()] as const,
  request: {
    params: AnnotationIdParamSchema,
    body: {
      content: {
        'application/json': {
          schema: UpdateAnnotationSchema,
        },
      },
    },
  },
  responses: {
    200: {
      content: { 'application/json': { schema: AnnotationSchema } },
      description: 'Updated annotation',
    },
    401: {
      content: { 'application/problem+json': { schema: ProblemDetailsSchema } },
      description: 'Authentication required',
    },
    403: {
      content: { 'application/problem+json': { schema: ProblemDetailsSchema } },
      description: 'Forbidden (not annotation owner)',
    },
    404: {
      content: { 'application/problem+json': { schema: ProblemDetailsSchema } },
      description: 'Annotation not found',
    },
    422: {
      content: { 'application/problem+json': { schema: ProblemDetailsSchema } },
      description: 'Validation failed',
    },
  },
});

const deleteAnnotationRoute = createRoute({
  method: 'delete',
  path: '/v1/annotations/{id}',
  tags: ['Annotations'],
  summary: 'Soft-delete a personal annotation',
  middleware: [requireAuth()] as const,
  request: {
    params: AnnotationIdParamSchema,
  },
  responses: {
    204: {
      description: 'Annotation deleted',
    },
    401: {
      content: { 'application/problem+json': { schema: ProblemDetailsSchema } },
      description: 'Authentication required',
    },
    403: {
      content: { 'application/problem+json': { schema: ProblemDetailsSchema } },
      description: 'Forbidden (not annotation owner)',
    },
    404: {
      content: { 'application/problem+json': { schema: ProblemDetailsSchema } },
      description: 'Annotation not found',
    },
  },
});

const listChaptersRoute = createRoute({
  method: 'get',
  path: '/v1/courses/{courseId}/chapters',
  tags: ['Annotations'],
  summary: 'List learner personal notebook chapters pinned inside a course',
  middleware: [requireAuth()] as const,
  request: {
    params: CourseIdParamSchema,
  },
  responses: {
    200: {
      content: { 'application/json': { schema: UserCourseChapterListSchema } },
      description: 'Personal notebook chapters',
    },
    401: {
      content: { 'application/problem+json': { schema: ProblemDetailsSchema } },
      description: 'Authentication required',
    },
  },
});

const createChapterRoute = createRoute({
  method: 'post',
  path: '/v1/courses/{courseId}/chapters',
  tags: ['Annotations'],
  summary: 'Create a personal notebook chapter pinned beside course units',
  middleware: [requireAuth()] as const,
  request: {
    params: CourseIdParamSchema,
    body: {
      content: {
        'application/json': {
          schema: CreateUserCourseChapterSchema,
        },
      },
    },
  },
  responses: {
    201: {
      content: { 'application/json': { schema: UserCourseChapterSchema } },
      description: 'Created notebook chapter',
    },
    401: {
      content: { 'application/problem+json': { schema: ProblemDetailsSchema } },
      description: 'Authentication required',
    },
    409: {
      content: { 'application/problem+json': { schema: ProblemDetailsSchema } },
      description: 'Duplicate chapter slug in course',
    },
    422: {
      content: { 'application/problem+json': { schema: ProblemDetailsSchema } },
      description: 'Validation failed',
    },
  },
});

const updateChapterRoute = createRoute({
  method: 'patch',
  path: '/v1/courses/{courseId}/chapters/{chapterId}',
  tags: ['Annotations'],
  summary: 'Update a personal notebook chapter',
  middleware: [requireAuth()] as const,
  request: {
    params: CourseChapterParamsSchema,
    body: {
      content: {
        'application/json': {
          schema: UpdateUserCourseChapterSchema,
        },
      },
    },
  },
  responses: {
    200: {
      content: { 'application/json': { schema: UserCourseChapterSchema } },
      description: 'Updated notebook chapter',
    },
    401: {
      content: { 'application/problem+json': { schema: ProblemDetailsSchema } },
      description: 'Authentication required',
    },
    403: {
      content: { 'application/problem+json': { schema: ProblemDetailsSchema } },
      description: 'Forbidden (not chapter owner)',
    },
    404: {
      content: { 'application/problem+json': { schema: ProblemDetailsSchema } },
      description: 'Notebook chapter not found',
    },
    409: {
      content: { 'application/problem+json': { schema: ProblemDetailsSchema } },
      description: 'Duplicate chapter slug in course',
    },
    422: {
      content: { 'application/problem+json': { schema: ProblemDetailsSchema } },
      description: 'Validation failed',
    },
  },
});

const deleteChapterRoute = createRoute({
  method: 'delete',
  path: '/v1/courses/{courseId}/chapters/{chapterId}',
  tags: ['Annotations'],
  summary: 'Soft-delete a personal notebook chapter',
  middleware: [requireAuth()] as const,
  request: {
    params: CourseChapterParamsSchema,
  },
  responses: {
    204: {
      description: 'Notebook chapter deleted',
    },
    401: {
      content: { 'application/problem+json': { schema: ProblemDetailsSchema } },
      description: 'Authentication required',
    },
    403: {
      content: { 'application/problem+json': { schema: ProblemDetailsSchema } },
      description: 'Forbidden (not chapter owner)',
    },
    404: {
      content: { 'application/problem+json': { schema: ProblemDetailsSchema } },
      description: 'Notebook chapter not found',
    },
  },
});

/**
 * Registers OpenAPI routes for personal annotations, backlinks, and course notebook chapters.
 */
export function createAnnotationsRoutes(
  annotationsService: AnnotationsService,
): OpenAPIHono<AppEnv> {
  const router = createOpenApiRouter<AppEnv>();

  router.openapi(listAnnotationsRoute, async (c) => {
    const auth = c.get('auth');
    if (!auth) {
      throw new UnauthorizedError();
    }
    const query = c.req.valid('query');
    const page = await annotationsService.listAnnotations(auth.user.id, query);
    return c.json(page, 200);
  });

  router.openapi(listBacklinksRoute, async (c) => {
    const auth = c.get('auth');
    if (!auth) {
      throw new UnauthorizedError();
    }
    const query = c.req.valid('query');
    const page = await annotationsService.listBacklinks(auth.user.id, query);
    return c.json(page, 200);
  });

  router.openapi(createAnnotationRoute, async (c) => {
    const auth = c.get('auth');
    if (!auth) {
      throw new UnauthorizedError();
    }
    const body = c.req.valid('json');
    const created = await annotationsService.createAnnotation(auth.user.id, body);
    return c.json(created, 201);
  });

  router.openapi(updateAnnotationRoute, async (c) => {
    const auth = c.get('auth');
    if (!auth) {
      throw new UnauthorizedError();
    }
    const { id } = c.req.valid('param');
    const body = c.req.valid('json');
    const updated = await annotationsService.updateAnnotation(auth.user.id, id, body);
    return c.json(updated, 200);
  });

  router.openapi(deleteAnnotationRoute, async (c) => {
    const auth = c.get('auth');
    if (!auth) {
      throw new UnauthorizedError();
    }
    const { id } = c.req.valid('param');
    await annotationsService.deleteAnnotation(auth.user.id, id);
    return c.body(null, 204);
  });

  router.openapi(listChaptersRoute, async (c) => {
    const auth = c.get('auth');
    if (!auth) {
      throw new UnauthorizedError();
    }
    const { courseId } = c.req.valid('param');
    const items = await annotationsService.listCourseChapters(auth.user.id, courseId);
    return c.json({ items }, 200);
  });

  router.openapi(createChapterRoute, async (c) => {
    const auth = c.get('auth');
    if (!auth) {
      throw new UnauthorizedError();
    }
    const { courseId } = c.req.valid('param');
    const body = c.req.valid('json');
    const created = await annotationsService.createCourseChapter(auth.user.id, courseId, body);
    return c.json(created, 201);
  });

  router.openapi(updateChapterRoute, async (c) => {
    const auth = c.get('auth');
    if (!auth) {
      throw new UnauthorizedError();
    }
    const { courseId, chapterId } = c.req.valid('param');
    const body = c.req.valid('json');
    const updated = await annotationsService.updateCourseChapter(
      auth.user.id,
      courseId,
      chapterId,
      body,
    );
    return c.json(updated, 200);
  });

  router.openapi(deleteChapterRoute, async (c) => {
    const auth = c.get('auth');
    if (!auth) {
      throw new UnauthorizedError();
    }
    const { courseId, chapterId } = c.req.valid('param');
    await annotationsService.deleteCourseChapter(auth.user.id, courseId, chapterId);
    return c.body(null, 204);
  });

  return router;
}
