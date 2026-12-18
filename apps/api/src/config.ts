import { z } from 'zod';

const EnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(8080),
  DATABASE_URL: z.string().url(),
  BETTER_AUTH_SECRET: z.string().min(32),
  BETTER_AUTH_URL: z.string().url().default('http://localhost:8080'),
  CORS_ORIGIN: z.string().min(1).default('http://localhost:3000'),
  GITHUB_CLIENT_ID: z.string().min(1).optional(),
  GITHUB_CLIENT_SECRET: z.string().min(1).optional(),
  GOOGLE_CLIENT_ID: z.string().min(1).optional(),
  GOOGLE_CLIENT_SECRET: z.string().min(1).optional(),
});

export type AppConfig = z.infer<typeof EnvSchema>;

/**
 * Parses and validates runtime environment variables once at startup.
 */
export function loadConfig(env: Record<string, string | undefined> = Bun.env): AppConfig {
  return EnvSchema.parse(env);
}
