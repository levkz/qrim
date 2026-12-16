import { createId } from '@qrim/shared';
import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import type { Database } from '../../db/client';
import { accounts, sessions, users, verifications } from './schema';

export interface CreateAuthOptions {
  db: Database;
  secret: string;
  baseUrl: string;
  trustedOrigins: string[];
}

/**
 * Configures Better Auth backed by Drizzle + PostgreSQL (`users`, `sessions`, `accounts`, `verifications`).
 */
export function createAuth(options: CreateAuthOptions) {
  return betterAuth({
    database: drizzleAdapter(options.db, {
      provider: 'pg',
      schema: {
        user: users,
        session: sessions,
        account: accounts,
        verification: verifications,
      },
    }),
    secret: options.secret,
    baseURL: options.baseUrl,
    trustedOrigins: options.trustedOrigins,
    emailAndPassword: {
      enabled: true,
    },
    advanced: {
      database: {
        generateId: () => createId(),
      },
    },
  });
}

export type QrimAuth = ReturnType<typeof createAuth>;
