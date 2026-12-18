import { OpenAPIHono } from '@hono/zod-openapi';
import type { Env } from 'hono';
import { AppError } from './errors';

/**
 * Creates an `OpenAPIHono` instance configured with Qrim's standard RFC 9457 `422` validation hook.
 */
export function createOpenApiRouter<TEnv extends Env = Env>(): OpenAPIHono<TEnv> {
  return new OpenAPIHono<TEnv>({
    defaultHook: (result) => {
      if (!result.success) {
        throw new AppError(422, 'VALIDATION_ERROR', 'Request validation failed', {
          issues: result.error.issues,
        });
      }
    },
  });
}
