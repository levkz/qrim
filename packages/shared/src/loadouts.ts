import { z } from 'zod';
import { CardFacetsSchema } from './facets';
import { createCursorPageSchema } from './pagination';
import {
  CardDirectionSchema,
  SkillTemplateSchema,
  SrsCardPreviewSchema,
  SrsCardSchema,
} from './srs';

export const LoadoutSourcesSchema = z.object({
  deckIds: z.array(z.string().uuid()).default([]),
  smartTagIds: z.array(z.string().uuid()).default([]),
  smartTagQueries: z.array(z.string().trim().min(1).max(500)).default([]),
});
export type LoadoutSources = z.infer<typeof LoadoutSourcesSchema>;

export const LoadoutFiltersSchema = z.object({
  includeFacets: z.array(z.string().trim().min(1).max(200)).default([]),
  excludeTags: z.array(z.string().trim().min(1).max(200)).default([]),
});
export type LoadoutFilters = z.infer<typeof LoadoutFiltersSchema>;

export const LoadoutSessionConfigSchema = z.object({
  modes: z.array(SkillTemplateSchema).default([]),
  directions: z.array(CardDirectionSchema).default([]),
  interleaveContrasts: z.boolean().default(false),
  includeNew: z.boolean().default(true),
  maxNew: z.number().int().min(0).max(500).default(20),
  maxReviews: z.number().int().min(1).max(1000).default(100),
  desiredRetention: z.number().min(0.7).max(0.99).nullable().default(null),
});
export type LoadoutSessionConfig = z.infer<typeof LoadoutSessionConfigSchema>;

export const LoadoutSchema = z.object({
  id: z.string(),
  userId: z.string(),
  slug: z.string().nullable(),
  name: z.string().min(1).max(160),
  description: z.string().max(1000),
  isBuiltin: z.boolean(),
  isPinned: z.boolean(),
  isPublic: z.boolean(),
  sources: LoadoutSourcesSchema,
  filters: LoadoutFiltersSchema,
  session: LoadoutSessionConfigSchema,
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type Loadout = z.infer<typeof LoadoutSchema>;

export const LoadoutPageSchema = createCursorPageSchema(LoadoutSchema);
export type LoadoutPage = z.infer<typeof LoadoutPageSchema>;

export const CreateLoadoutSchema = z.object({
  slug: z
    .string()
    .trim()
    .min(2)
    .max(80)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Slug must be lowercase kebab-case')
    .nullable()
    .optional(),
  name: z.string().trim().min(1).max(160),
  description: z.string().trim().max(1000).default(''),
  isPinned: z.boolean().default(false),
  isPublic: z.boolean().default(false),
  sources: LoadoutSourcesSchema.default({}),
  filters: LoadoutFiltersSchema.default({}),
  session: LoadoutSessionConfigSchema.default({}),
});
export type CreateLoadoutInput = z.infer<typeof CreateLoadoutSchema>;

export const UpdateLoadoutSchema = z.object({
  slug: z
    .string()
    .trim()
    .min(2)
    .max(80)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Slug must be lowercase kebab-case')
    .nullable()
    .optional(),
  name: z.string().trim().min(1).max(160).optional(),
  description: z.string().trim().max(1000).optional(),
  isPinned: z.boolean().optional(),
  isPublic: z.boolean().optional(),
  sources: LoadoutSourcesSchema.optional(),
  filters: LoadoutFiltersSchema.optional(),
  session: LoadoutSessionConfigSchema.optional(),
});
export type UpdateLoadoutInput = z.infer<typeof UpdateLoadoutSchema>;

export const LoadoutDueQuerySchema = z.object({
  asOf: z.string().datetime().optional(),
});
export type LoadoutDueQuery = z.infer<typeof LoadoutDueQuerySchema>;

export const LoadoutDueCountsSchema = z.object({
  total: z.number().int().nonnegative(),
  newCount: z.number().int().nonnegative(),
  reviewCount: z.number().int().nonnegative(),
});
export type LoadoutDueCounts = z.infer<typeof LoadoutDueCountsSchema>;

export const StudyCardContentSchema = z.object({
  front: z.string(),
  back: z.string(),
  acceptedAnswers: z.array(z.string()),
  languageCode: z.string(),
  facets: CardFacetsSchema,
});
export type StudyCardContent = z.infer<typeof StudyCardContentSchema>;

export const LoadoutDueCardSchema = SrsCardSchema.extend({
  content: StudyCardContentSchema,
  preview: SrsCardPreviewSchema,
});
export type LoadoutDueCard = z.infer<typeof LoadoutDueCardSchema>;

export const LoadoutDueResponseSchema = z.object({
  loadout: LoadoutSchema,
  cards: z.array(LoadoutDueCardSchema),
  counts: LoadoutDueCountsSchema,
});
export type LoadoutDueResponse = z.infer<typeof LoadoutDueResponseSchema>;
