import { z } from 'zod';

export const OAUTH_PROVIDERS = ['github', 'google'] as const;

export const OAuthProviderSchema = z.enum(OAUTH_PROVIDERS);
export type OAuthProvider = z.infer<typeof OAuthProviderSchema>;

export const OAuthProvidersResponseSchema = z.object({
  providers: z.array(OAuthProviderSchema),
});
export type OAuthProvidersResponse = z.infer<typeof OAuthProvidersResponseSchema>;

export const PAT_SCOPES = [
  'profile:read',
  'profile:write',
  'decks:read',
  'decks:write',
  'srs:read',
  'srs:write',
  'lexicon:read',
  'lexicon:write',
  'loadouts:read',
  'loadouts:write',
  'tokens:manage',
] as const;

export const PatScopeSchema = z.enum(PAT_SCOPES);
export type PatScope = z.infer<typeof PatScopeSchema>;

export const PersonalAccessTokenSchema = z.object({
  id: z.string().uuid(),
  name: z.string().min(1).max(100),
  prefix: z.string().min(1).max(24),
  scopes: z.array(PatScopeSchema).min(1),
  lastUsedAt: z.string().datetime().nullable(),
  expiresAt: z.string().datetime().nullable(),
  revokedAt: z.string().datetime().nullable(),
  createdAt: z.string().datetime(),
});
export type PersonalAccessToken = z.infer<typeof PersonalAccessTokenSchema>;

export const CreatePatSchema = z.object({
  name: z.string().trim().min(1).max(100),
  scopes: z.array(PatScopeSchema).min(1).max(20),
  expiresInDays: z.number().int().min(1).max(3650).optional(),
});
export type CreatePatInput = z.infer<typeof CreatePatSchema>;

export const CreatePatResponseSchema = z.object({
  token: PersonalAccessTokenSchema,
  plaintextToken: z.string().min(1),
});
export type CreatePatResponse = z.infer<typeof CreatePatResponseSchema>;

export const PatListResponseSchema = z.object({
  items: z.array(PersonalAccessTokenSchema),
});
export type PatListResponse = z.infer<typeof PatListResponseSchema>;
