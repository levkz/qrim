import pino, { type Logger } from 'pino';
import type { AppConfig } from '../config';

export type { Logger };

/**
 * Creates a structured pino logger configured for the current runtime environment.
 */
export function createLogger(nodeEnv: AppConfig['NODE_ENV']): Logger {
  return pino({
    level: nodeEnv === 'test' ? 'silent' : nodeEnv === 'development' ? 'debug' : 'info',
    redact: {
      paths: ['req.headers.authorization', 'req.headers.cookie', '*.password', '*.token'],
      censor: '[REDACTED]',
    },
  });
}
