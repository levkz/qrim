import type { PatScope } from '@qrim/shared';
import type { MiddlewareHandler } from 'hono';
import type { RequestIdVariables } from 'hono/request-id';
import { ForbiddenError, UnauthorizedError } from '../../lib/errors';
import type { QrimAuth } from './auth';
import { type IdentityService, PAT_TOKEN_PREFIX } from './service';

export type AuthContext = {
  user: {
    id: string;
    email: string;
    name: string;
  };
  session: {
    id: string;
    expiresAt: Date;
  } | null;
  token: {
    id: string;
    scopes: PatScope[];
  } | null;
};

export type AppEnv = {
  Variables: RequestIdVariables & {
    auth: AuthContext | null;
  };
};

function extractBearerToken(authorizationHeader: string | null): string | null {
  if (!authorizationHeader) {
    return null;
  }
  const match = authorizationHeader.match(/^Bearer\s+(\S+)$/i);
  return match?.[1] ?? null;
}

/**
 * Resolves the caller's scoped PAT (`Authorization: Bearer qrim_pat_...`) or Better Auth session
 * without rejecting unauthenticated requests.
 */
export function createAuthResolverMiddleware(
  auth?: QrimAuth,
  identityService?: IdentityService,
): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    const bearerToken = extractBearerToken(c.req.raw.headers.get('authorization'));
    if (bearerToken?.startsWith(PAT_TOKEN_PREFIX)) {
      if (!identityService) {
        c.set('auth', null);
        await next();
        return;
      }

      const verified = await identityService.verifyPat(bearerToken);
      if (!verified) {
        c.set('auth', null);
        await next();
        return;
      }

      c.set('auth', {
        user: verified.user,
        session: null,
        token: {
          id: verified.tokenId,
          scopes: verified.scopes,
        },
      });
      await next();
      return;
    }

    if (!auth) {
      c.set('auth', null);
      await next();
      return;
    }

    const result = await auth.api.getSession({
      headers: c.req.raw.headers,
    });

    if (!result) {
      c.set('auth', null);
      await next();
      return;
    }

    c.set('auth', {
      user: {
        id: result.user.id,
        email: result.user.email,
        name: result.user.name,
      },
      session: {
        id: result.session.id,
        expiresAt: new Date(result.session.expiresAt),
      },
      token: null,
    });

    await next();
  };
}

/**
 * Enforces an authenticated caller on protected Hono routes.
 */
export function requireAuth(): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    if (c.get('auth') === null) {
      throw new UnauthorizedError();
    }
    await next();
  };
}

/**
 * Enforces required PAT scopes when authenticated via a Personal Access Token.
 * Interactive Better Auth web sessions (`token === null`) have full user permissions.
 */
export function requireScope(...requiredScopes: PatScope[]): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    const auth = c.get('auth');
    if (auth === null) {
      throw new UnauthorizedError();
    }

    if (auth.token !== null) {
      const missing = requiredScopes.filter((scope) => !auth.token?.scopes.includes(scope));
      if (missing.length > 0) {
        throw new ForbiddenError(`Token lacks required scope: ${missing.join(', ')}`);
      }
    }

    await next();
  };
}
