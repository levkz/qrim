export {
  buildSocialProvidersConfig,
  createAuth,
  type CreateAuthOptions,
  getEnabledOAuthProviders,
  type OAuthProviderCredentials,
  type QrimAuth,
  type SocialProvidersConfig,
} from './auth';
export {
  type AppEnv,
  type AuthContext,
  createAuthResolverMiddleware,
  requireAuth,
  requireScope,
} from './middleware';
export { createPatRepository, type PatRepository } from './repository';
export { createIdentityRoutes, type CreateIdentityRoutesOptions } from './routes';
export {
  accounts,
  personalAccessTokens,
  sessions,
  users,
  verifications,
} from './schema';
export {
  createIdentityService,
  type CreateIdentityServiceDeps,
  type IdentityService,
  PAT_TOKEN_PREFIX,
  type VerifiedPat,
} from './service';
