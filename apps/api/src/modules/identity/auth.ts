import { type OAuthProvider, createId } from '@qrim/shared';
import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { bearer } from 'better-auth/plugins';
import type { Database } from '../../db/client';
import { accounts, sessions, users, verifications } from './schema';

export interface OAuthProviderCredentials {
  clientId: string;
  clientSecret: string;
}

export interface SocialProvidersConfig {
  github?: OAuthProviderCredentials | undefined;
  google?: OAuthProviderCredentials | undefined;
}

export interface CreateAuthOptions {
  db: Database;
  secret: string;
  baseUrl: string;
  trustedOrigins: string[];
  socialProviders?: SocialProvidersConfig | undefined;
}

/**
 * Extracts configured OAuth provider credentials from validated app config.
 */
export function buildSocialProvidersConfig(config: {
  GITHUB_CLIENT_ID?: string | undefined;
  GITHUB_CLIENT_SECRET?: string | undefined;
  GOOGLE_CLIENT_ID?: string | undefined;
  GOOGLE_CLIENT_SECRET?: string | undefined;
}): SocialProvidersConfig {
  const providers: SocialProvidersConfig = {};
  if (config.GITHUB_CLIENT_ID && config.GITHUB_CLIENT_SECRET) {
    providers.github = {
      clientId: config.GITHUB_CLIENT_ID,
      clientSecret: config.GITHUB_CLIENT_SECRET,
    };
  }
  if (config.GOOGLE_CLIENT_ID && config.GOOGLE_CLIENT_SECRET) {
    providers.google = {
      clientId: config.GOOGLE_CLIENT_ID,
      clientSecret: config.GOOGLE_CLIENT_SECRET,
    };
  }
  return providers;
}

/**
 * Lists the OAuth provider identifiers enabled in the current configuration.
 */
export function getEnabledOAuthProviders(socialProviders?: SocialProvidersConfig): OAuthProvider[] {
  if (!socialProviders) {
    return [];
  }
  const enabled: OAuthProvider[] = [];
  if (socialProviders.github) {
    enabled.push('github');
  }
  if (socialProviders.google) {
    enabled.push('google');
  }
  return enabled;
}

/**
 * Configures Better Auth backed by Drizzle + PostgreSQL (`users`, `sessions`, `accounts`, `verifications`)
 * with email/password, bearer session tokens, and optional GitHub/Google OAuth providers.
 */
export function createAuth(options: CreateAuthOptions) {
  const socialProviders = {
    ...(options.socialProviders?.github ? { github: options.socialProviders.github } : {}),
    ...(options.socialProviders?.google ? { google: options.socialProviders.google } : {}),
  };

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
    ...(Object.keys(socialProviders).length > 0 ? { socialProviders } : {}),
    plugins: [bearer()],
    advanced: {
      database: {
        generateId: () => createId(),
      },
    },
  });
}

export type QrimAuth = ReturnType<typeof createAuth>;
