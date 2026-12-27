import { OpenAPIHono, createRoute } from '@hono/zod-openapi';
import {
  AccountExportBundleSchema,
  MeResponseSchema,
  ProblemDetailsSchema,
  UpdateUserProfileSchema,
  UserProfileSchema,
} from '@qrim/shared';
import { UnauthorizedError } from '../../lib/errors';
import { type AppEnv, requireAuth, requireScope } from '../identity';
import type { UsersService } from './service';

const getMeRoute = createRoute({
  method: 'get',
  path: '/v1/me',
  tags: ['Users'],
  summary: 'Get authenticated caller identity and study profile',
  middleware: [requireAuth(), requireScope('profile:read')] as const,
  responses: {
    200: {
      content: {
        'application/json': {
          schema: MeResponseSchema,
        },
      },
      description: 'Authenticated user and profile',
    },
    401: {
      content: {
        'application/problem+json': {
          schema: ProblemDetailsSchema,
        },
      },
      description: 'Authentication required',
    },
  },
});

const updateMyProfileRoute = createRoute({
  method: 'patch',
  path: '/v1/me/profile',
  tags: ['Users'],
  summary: 'Update authenticated caller study profile',
  middleware: [requireAuth(), requireScope('profile:write')] as const,
  request: {
    body: {
      content: {
        'application/json': {
          schema: UpdateUserProfileSchema,
        },
      },
    },
  },
  responses: {
    200: {
      content: {
        'application/json': {
          schema: UserProfileSchema,
        },
      },
      description: 'Updated user profile',
    },
    401: {
      content: {
        'application/problem+json': {
          schema: ProblemDetailsSchema,
        },
      },
      description: 'Authentication required',
    },
    422: {
      content: {
        'application/problem+json': {
          schema: ProblemDetailsSchema,
        },
      },
      description: 'Validation failed',
    },
  },
});

const exportMeRoute = createRoute({
  method: 'get',
  path: '/v1/me/export',
  tags: ['Users'],
  summary: 'Export full single-user account portability bundle',
  middleware: [requireAuth(), requireScope('profile:read')] as const,
  responses: {
    200: {
      content: {
        'application/json': {
          schema: AccountExportBundleSchema,
        },
      },
      description: 'Account portability archive bundle',
    },
    401: {
      content: {
        'application/problem+json': {
          schema: ProblemDetailsSchema,
        },
      },
      description: 'Authentication required',
    },
  },
});

/**
 * Registers user identity and profile routes (`/v1/me`, `/v1/me/profile`).
 */
export function createUsersRoutes(usersService: UsersService): OpenAPIHono<AppEnv> {
  const router = new OpenAPIHono<AppEnv>();

  router.openapi(getMeRoute, async (c) => {
    const auth = c.get('auth');
    if (!auth) {
      throw new UnauthorizedError();
    }

    const profile = await usersService.getOrCreateProfile(auth.user.id, auth.user.name);
    return c.json(
      {
        id: auth.user.id,
        email: auth.user.email,
        name: auth.user.name,
        profile,
      },
      200,
    );
  });

  router.openapi(updateMyProfileRoute, async (c) => {
    const auth = c.get('auth');
    if (!auth) {
      throw new UnauthorizedError();
    }

    const body = c.req.valid('json');
    const updated = await usersService.updateProfile(auth.user.id, auth.user.name, body);
    return c.json(updated, 200);
  });

  router.openapi(exportMeRoute, async (c) => {
    const auth = c.get('auth');
    if (!auth) {
      throw new UnauthorizedError();
    }

    const bundle = await usersService.exportAccount(auth.user);
    return c.json(bundle, 200);
  });

  return router;
}
