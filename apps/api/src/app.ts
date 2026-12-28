import type { OpenAPIHono } from '@hono/zod-openapi';
import type { OAuthProvider, ProblemDetails, ServerCapabilities } from '@qrim/shared';
import { Scalar } from '@scalar/hono-api-reference';
import { cors } from 'hono/cors';
import { HTTPException } from 'hono/http-exception';
import { requestId } from 'hono/request-id';
import { secureHeaders } from 'hono/secure-headers';
import { ZodError } from 'zod';
import { AppError, type AppErrorStatus } from './lib/errors';
import type { Logger } from './lib/logger';
import { createOpenApiRouter } from './lib/openapi';
import { type AnnotationsService, createAnnotationsRoutes } from './modules/annotations';
import { type CoursesService, createCoursesRoutes } from './modules/courses';
import { type DecksService, createDecksRoutes } from './modules/decks';
import {
  type AppEnv,
  type IdentityService,
  type QrimAuth,
  createAuthResolverMiddleware,
  createIdentityRoutes,
} from './modules/identity';
import { type InputService, createInputRoutes, createInputService } from './modules/input';
import { type LexiconService, createLexiconRoutes } from './modules/lexicon';
import { type LoadoutsService, createLoadoutsRoutes } from './modules/loadouts';
import { type SrsService, createSrsRoutes } from './modules/srs';
import { createSystemRoutes } from './modules/system';
import { type UsersService, createUsersRoutes } from './modules/users';

export type CreateAppOptions = {
  corsOrigin: string;
  logger: Logger;
  capabilities: ServerCapabilities;
  auth?: QrimAuth;
  identityService?: IdentityService;
  oauthProviders?: OAuthProvider[];
  usersService?: UsersService;
  inputService?: InputService;
  lexiconService?: LexiconService;
  decksService?: DecksService;
  srsService?: SrsService;
  loadoutsService?: LoadoutsService;
  coursesService?: CoursesService;
  annotationsService?: AnnotationsService;
};

const unconfiguredUsersService: UsersService = {
  async getOrCreateProfile() {
    throw new AppError(500, 'SERVICE_UNCONFIGURED', 'Users service is not configured');
  },
  async updateProfile() {
    throw new AppError(500, 'SERVICE_UNCONFIGURED', 'Users service is not configured');
  },
  async exportAccount() {
    throw new AppError(500, 'SERVICE_UNCONFIGURED', 'Users service is not configured');
  },
};

function unconfiguredService<T extends object>(name: string): T {
  return new Proxy({} as T, {
    get(_target, prop) {
      return async () => {
        throw new AppError(
          500,
          'SERVICE_UNCONFIGURED',
          `${name} service is not configured (called ${String(prop)})`,
        );
      };
    },
  });
}

function problemResponse(problem: ProblemDetails, status: ProblemDetails['status']): Response {
  return new Response(JSON.stringify(problem), {
    status,
    headers: {
      'Content-Type': 'application/problem+json',
    },
  });
}

function toAppStatus(status: number): AppErrorStatus {
  if (
    status === 400 ||
    status === 401 ||
    status === 403 ||
    status === 404 ||
    status === 409 ||
    status === 422 ||
    status === 429
  ) {
    return status;
  }
  return 500;
}

/**
 * Assembles the Hono OpenAPI application with middleware, routes, and RFC 9457 error handling.
 */
export function createApp(options: CreateAppOptions): OpenAPIHono<AppEnv> {
  const app = createOpenApiRouter<AppEnv>();

  app.use('*', requestId());

  app.use('*', async (c, next) => {
    const startedAt = performance.now();
    await next();
    const durationMs = Math.round((performance.now() - startedAt) * 100) / 100;
    const auth = c.get('auth');
    options.logger.info(
      {
        method: c.req.method,
        path: c.req.path,
        status: c.res.status,
        durationMs,
        requestId: c.get('requestId'),
        ...(auth ? { userId: auth.user.id } : {}),
      },
      'http_request',
    );
  });

  app.use('*', secureHeaders());
  app.use('*', cors({ origin: options.corsOrigin, credentials: true }));
  app.use('*', createAuthResolverMiddleware(options.auth, options.identityService));

  if (options.auth) {
    const auth = options.auth;
    app.on(['POST', 'GET'], '/api/auth/*', (c) => auth.handler(c.req.raw));
  }

  app.route('/', createSystemRoutes(options.capabilities));
  app.route(
    '/',
    createIdentityRoutes({
      identityService: options.identityService ?? unconfiguredService<IdentityService>('Identity'),
      oauthProviders: options.oauthProviders,
    }),
  );
  app.route('/', createUsersRoutes(options.usersService ?? unconfiguredUsersService));
  app.route('/', createInputRoutes(options.inputService ?? createInputService()));
  app.route(
    '/',
    createLexiconRoutes(options.lexiconService ?? unconfiguredService<LexiconService>('Lexicon')),
  );
  app.route(
    '/',
    createDecksRoutes(options.decksService ?? unconfiguredService<DecksService>('Decks')),
  );
  app.route('/', createSrsRoutes(options.srsService ?? unconfiguredService<SrsService>('Srs')));
  app.route(
    '/',
    createLoadoutsRoutes(
      options.loadoutsService ?? unconfiguredService<LoadoutsService>('Loadouts'),
    ),
  );
  app.route(
    '/',
    createCoursesRoutes(options.coursesService ?? unconfiguredService<CoursesService>('Courses')),
  );
  app.route(
    '/',
    createAnnotationsRoutes(
      options.annotationsService ?? unconfiguredService<AnnotationsService>('Annotations'),
    ),
  );

  app.doc31('/openapi.json', {
    openapi: '3.1.0',
    info: {
      title: 'Qrim API',
      version: '0.1.0',
    },
  });

  app.get(
    '/docs',
    Scalar({
      url: '/openapi.json',
      pageTitle: 'Qrim API Reference',
    }),
  );

  app.notFound((c) => {
    const reqId = c.get('requestId');
    return problemResponse(
      {
        type: 'https://qrim.org/errors/NOT_FOUND',
        title: 'NOT_FOUND',
        status: 404,
        detail: `Route ${c.req.method} ${c.req.path} not found`,
        code: 'NOT_FOUND',
        requestId: reqId,
      },
      404,
    );
  });

  app.onError((err, c) => {
    const reqId = c.get('requestId');

    if (err instanceof AppError) {
      return problemResponse(
        {
          type: `https://qrim.org/errors/${err.code}`,
          title: err.code,
          status: err.status,
          detail: err.message,
          code: err.code,
          requestId: reqId,
          ...(err.details !== undefined ? { details: err.details } : {}),
        },
        err.status,
      );
    }

    if (err instanceof ZodError) {
      return problemResponse(
        {
          type: 'https://qrim.org/errors/VALIDATION_ERROR',
          title: 'VALIDATION_ERROR',
          status: 422,
          detail: 'Request validation failed',
          code: 'VALIDATION_ERROR',
          requestId: reqId,
          details: { issues: err.issues },
        },
        422,
      );
    }

    if (err instanceof HTTPException) {
      const status = toAppStatus(err.status);
      return problemResponse(
        {
          type: 'https://qrim.org/errors/HTTP_ERROR',
          title: 'HTTP_ERROR',
          status,
          detail: err.message,
          code: 'HTTP_ERROR',
          requestId: reqId,
        },
        status,
      );
    }

    options.logger.error({ err, requestId: reqId }, 'Unhandled error');

    return problemResponse(
      {
        type: 'https://qrim.org/errors/INTERNAL_SERVER_ERROR',
        title: 'INTERNAL_SERVER_ERROR',
        status: 500,
        detail: 'An unexpected error occurred',
        code: 'INTERNAL_SERVER_ERROR',
        requestId: reqId,
      },
      500,
    );
  });

  return app;
}
