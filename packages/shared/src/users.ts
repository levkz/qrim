import { z } from 'zod';

/** User study preferences and public profile metadata. */
export const UserProfileSchema = z.object({
  userId: z.string(),
  displayName: z.string().min(1).max(80),
  timezone: z.string().min(1).max(64),
  dayCutoffOffsetMins: z.number().int().min(0).max(720),
  nativeLanguages: z.array(z.string()),
  learningLanguages: z.array(z.string()),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export type UserProfile = z.infer<typeof UserProfileSchema>;

/** Partial update payload for `PATCH /v1/me/profile`. */
export const UpdateUserProfileSchema = z.object({
  displayName: z.string().min(1).max(80).optional(),
  timezone: z.string().min(1).max(64).optional(),
  dayCutoffOffsetMins: z.number().int().min(0).max(720).optional(),
  nativeLanguages: z.array(z.string().min(1).max(32)).max(20).optional(),
  learningLanguages: z.array(z.string().min(1).max(32)).max(20).optional(),
});

export type UpdateUserProfile = z.infer<typeof UpdateUserProfileSchema>;

/** Authenticated caller identity combined with study profile (`GET /v1/me`). */
export const MeResponseSchema = z.object({
  id: z.string(),
  email: z.string().email(),
  name: z.string(),
  profile: UserProfileSchema,
});

export type MeResponse = z.infer<typeof MeResponseSchema>;
