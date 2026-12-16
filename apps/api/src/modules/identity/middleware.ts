import type { MiddlewareHandler } from 'hono';
import type { RequestIdVariables } from 'hono/request-id';
import { UnauthorizedError } from '../../lib/errors';
import type { QrimAuth } from './auth';

export type AuthContext = {
  user: {
    id: string;
    email: string;
    name: string;
  };
  session: {
    id: string;
    expiresAt: Date;
  };
};

export type AppEnv = {
  Variables: RequestIdVariables & {
    auth: AuthContext | null;
  };
};

/**
 * Resolves the caller's Better Auth session (if any) without rejecting unauthenticated requests.
 */
export function createAuthResolverMiddleware(auth?: QrimAuth): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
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
