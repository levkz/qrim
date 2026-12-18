import { z } from 'zod';
import { createCursorPageSchema } from './pagination';

export const TargetItemTypeSchema = z.enum([
  'sense',
  'chunk',
  'grammar_point',
  'minimal_pair',
  'deck_card',
]);
export type TargetItemType = z.infer<typeof TargetItemTypeSchema>;

export const SkillTemplateSchema = z.enum([
  'receptive_recall',
  'productive_typed',
  'listening_dictation',
  'cloze',
  'speaking',
  'grammar_contrast',
]);
export type SkillTemplate = z.infer<typeof SkillTemplateSchema>;

export const CardDirectionSchema = z.enum([
  'l2_to_l1',
  'l1_to_l2',
  'listening',
  'cloze',
  'speaking',
  'contrast',
]);
export type CardDirection = z.infer<typeof CardDirectionSchema>;

const SKILL_DEFAULT_DIRECTIONS: Record<SkillTemplate, CardDirection> = {
  receptive_recall: 'l2_to_l1',
  productive_typed: 'l1_to_l2',
  listening_dictation: 'listening',
  cloze: 'cloze',
  speaking: 'speaking',
  grammar_contrast: 'contrast',
};

/** Maps a skill template to its canonical default direction for direction-separated cards. */
export function defaultDirectionForSkill(skillTemplate: SkillTemplate): CardDirection {
  return SKILL_DEFAULT_DIRECTIONS[skillTemplate];
}

export const CardStateSchema = z.enum(['new', 'learning', 'review', 'relearning']);
export type CardState = z.infer<typeof CardStateSchema>;

export const ReviewRatingSchema = z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]);
export type ReviewRating = z.infer<typeof ReviewRatingSchema>;

export const ReviewTypeSchema = z.enum(['scheduled', 'cram', 'filtered', 'reset']);
export type ReviewType = z.infer<typeof ReviewTypeSchema>;

export const SchedulerIdSchema = z.enum(['fsrs-6']);
export type SchedulerId = z.infer<typeof SchedulerIdSchema>;

export const SrsCardSchema = z.object({
  id: z.string().uuid(),
  userId: z.string(),
  deckId: z.string().uuid().nullable(),
  targetItemType: TargetItemTypeSchema,
  targetItemId: z.string().uuid(),
  targetRevision: z.string().nullable(),
  senseId: z.string().uuid().nullable(),
  lexemeId: z.string().uuid().nullable(),
  siblingGroupKey: z.string().nullable(),
  skillTemplate: SkillTemplateSchema,
  direction: CardDirectionSchema,
  state: CardStateSchema,
  stability: z.number().nonnegative(),
  difficulty: z.number().nonnegative(),
  reps: z.number().int().nonnegative(),
  lapses: z.number().int().nonnegative(),
  scheduledDays: z.number().int().nonnegative(),
  learningStep: z.number().int().nonnegative(),
  dueAt: z.string().datetime(),
  lastReviewAt: z.string().datetime().nullable(),
  buriedUntil: z.string().datetime().nullable(),
  suspended: z.boolean(),
  schedulerId: SchedulerIdSchema,
  paramsHash: z.string(),
  desiredRetention: z.number().min(0.7).max(0.99),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type SrsCard = z.infer<typeof SrsCardSchema>;

export const SrsIntervalPreviewItemSchema = z.object({
  state: CardStateSchema,
  scheduledDays: z.number().int().nonnegative(),
  dueAt: z.string().datetime(),
  stability: z.number().nonnegative(),
  difficulty: z.number().nonnegative(),
});
export type SrsIntervalPreviewItem = z.infer<typeof SrsIntervalPreviewItemSchema>;

export const SrsCardPreviewSchema = z.object({
  again: SrsIntervalPreviewItemSchema,
  hard: SrsIntervalPreviewItemSchema,
  good: SrsIntervalPreviewItemSchema,
  easy: SrsIntervalPreviewItemSchema,
});
export type SrsCardPreview = z.infer<typeof SrsCardPreviewSchema>;

export const SrsCardDetailSchema = SrsCardSchema.extend({
  retrievability: z.number().min(0).max(1),
  preview: SrsCardPreviewSchema,
});
export type SrsCardDetail = z.infer<typeof SrsCardDetailSchema>;

export const CreateSrsCardSchema = z.object({
  id: z.string().uuid().optional(),
  deckId: z.string().uuid().nullable().optional(),
  targetItemType: TargetItemTypeSchema,
  targetItemId: z.string().uuid(),
  targetRevision: z.string().trim().min(1).max(120).nullable().optional(),
  senseId: z.string().uuid().nullable().optional(),
  lexemeId: z.string().uuid().nullable().optional(),
  siblingGroupKey: z.string().trim().min(1).max(200).nullable().optional(),
  skillTemplate: SkillTemplateSchema,
  direction: CardDirectionSchema.optional(),
  desiredRetention: z.number().min(0.7).max(0.99).default(0.9),
});
export type CreateSrsCardInput = z.infer<typeof CreateSrsCardSchema>;

export const EnrollDirectionSpecSchema = z.object({
  skillTemplate: SkillTemplateSchema,
  direction: CardDirectionSchema.optional(),
});
export type EnrollDirectionSpec = z.infer<typeof EnrollDirectionSpecSchema>;

export const EnrollSrsCardsSchema = z.object({
  deckId: z.string().uuid().nullable().optional(),
  targetItemType: TargetItemTypeSchema,
  targetItemId: z.string().uuid(),
  targetRevision: z.string().trim().min(1).max(120).nullable().optional(),
  senseId: z.string().uuid().nullable().optional(),
  lexemeId: z.string().uuid().nullable().optional(),
  siblingGroupKey: z.string().trim().min(1).max(200).nullable().optional(),
  desiredRetention: z.number().min(0.7).max(0.99).default(0.9),
  templates: z
    .array(EnrollDirectionSpecSchema)
    .min(1)
    .max(6)
    .default([
      { skillTemplate: 'receptive_recall', direction: 'l2_to_l1' },
      { skillTemplate: 'productive_typed', direction: 'l1_to_l2' },
    ]),
});
export type EnrollSrsCardsInput = z.infer<typeof EnrollSrsCardsSchema>;

export const EnrollSrsCardsResponseSchema = z.object({
  cards: z.array(SrsCardSchema),
  createdCount: z.number().int().nonnegative(),
});
export type EnrollSrsCardsResponse = z.infer<typeof EnrollSrsCardsResponseSchema>;

export const UpdateSrsCardSchema = z.object({
  suspended: z.boolean().optional(),
  desiredRetention: z.number().min(0.7).max(0.99).optional(),
  buriedUntil: z.string().datetime().nullable().optional(),
});
export type UpdateSrsCardInput = z.infer<typeof UpdateSrsCardSchema>;

export const SrsCardsQuerySchema = z.object({
  deckId: z.string().uuid().optional(),
  targetItemType: TargetItemTypeSchema.optional(),
  targetItemId: z.string().uuid().optional(),
  skillTemplate: SkillTemplateSchema.optional(),
  direction: CardDirectionSchema.optional(),
  state: CardStateSchema.optional(),
  cursor: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});
export type SrsCardsQuery = z.infer<typeof SrsCardsQuerySchema>;

export const SrsDueQuerySchema = z.object({
  deckId: z.string().uuid().optional(),
  skillTemplate: SkillTemplateSchema.optional(),
  direction: CardDirectionSchema.optional(),
  includeNew: z
    .enum(['true', 'false'])
    .default('true')
    .transform((v) => v === 'true'),
  asOf: z.string().datetime().optional(),
  cursor: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});
export type SrsDueQuery = z.infer<typeof SrsDueQuerySchema>;

export const SrsCardPageSchema = createCursorPageSchema(SrsCardSchema);
export type SrsCardPage = z.infer<typeof SrsCardPageSchema>;

export const SubmitReviewItemSchema = z.object({
  reviewId: z.string().uuid(),
  cardId: z.string().uuid(),
  rating: ReviewRatingSchema,
  reviewTime: z.string().datetime(),
  reviewType: ReviewTypeSchema.default('scheduled'),
  durationMs: z.number().int().min(0).max(3_600_000).default(0),
  answerGiven: z.string().max(2000).nullable().optional(),
  correct: z.boolean().nullable().optional(),
  hintUsed: z.boolean().default(false),
  clientId: z.string().trim().min(1).max(120).nullable().optional(),
  timezone: z.string().trim().min(1).max(64).optional(),
  dayCutoffOffsetMins: z.number().int().min(0).max(720).optional(),
});
export type SubmitReviewItem = z.infer<typeof SubmitReviewItemSchema>;

export const SubmitReviewBatchSchema = z.object({
  reviews: z.array(SubmitReviewItemSchema).min(1).max(500),
});
export type SubmitReviewBatchInput = z.infer<typeof SubmitReviewBatchSchema>;

export const ReviewLogEntrySchema = z.object({
  reviewId: z.string().uuid(),
  userId: z.string(),
  cardId: z.string().uuid(),
  targetItemType: TargetItemTypeSchema,
  targetItemId: z.string().uuid(),
  targetRevision: z.string().nullable(),
  reviewTime: z.string().datetime(),
  dayCutoffOffsetMins: z.number().int().min(0).max(720),
  timezone: z.string(),
  rating: ReviewRatingSchema,
  stateBefore: CardStateSchema,
  stateAfter: CardStateSchema,
  reviewType: ReviewTypeSchema,
  elapsedSeconds: z.number().int().nonnegative(),
  scheduledIntervalDays: z.number().int().nonnegative(),
  dBefore: z.number().nonnegative(),
  sBefore: z.number().nonnegative(),
  dAfter: z.number().nonnegative(),
  sAfter: z.number().nonnegative(),
  schedulerId: SchedulerIdSchema,
  paramsHash: z.string(),
  skillTemplate: SkillTemplateSchema,
  direction: CardDirectionSchema,
  durationMs: z.number().int().nonnegative(),
  answerGiven: z.string().nullable(),
  correct: z.boolean().nullable(),
  hintUsed: z.boolean(),
  clientId: z.string().nullable(),
  createdAt: z.string().datetime(),
});
export type ReviewLogEntry = z.infer<typeof ReviewLogEntrySchema>;

export const ReviewBatchResultItemSchema = z.object({
  reviewId: z.string().uuid(),
  cardId: z.string().uuid(),
  status: z.enum(['applied', 'deduplicated']),
  review: ReviewLogEntrySchema,
});
export type ReviewBatchResultItem = z.infer<typeof ReviewBatchResultItemSchema>;

export const ReviewBatchResponseSchema = z.object({
  results: z.array(ReviewBatchResultItemSchema),
  updatedCards: z.array(SrsCardSchema),
  buriedSiblingIds: z.array(z.string().uuid()),
  appliedCount: z.number().int().nonnegative(),
  deduplicatedCount: z.number().int().nonnegative(),
});
export type ReviewBatchResponse = z.infer<typeof ReviewBatchResponseSchema>;

export const ReviewLogQuerySchema = z.object({
  cardId: z.string().uuid().optional(),
  since: z.string().datetime().optional(),
  until: z.string().datetime().optional(),
  order: z.enum(['asc', 'desc']).default('desc'),
  cursor: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});
export type ReviewLogQuery = z.infer<typeof ReviewLogQuerySchema>;

export const ReviewLogPageSchema = createCursorPageSchema(ReviewLogEntrySchema);
export type ReviewLogPage = z.infer<typeof ReviewLogPageSchema>;

export const SrsStatsQuerySchema = z.object({
  asOf: z.string().datetime().optional(),
});
export type SrsStatsQuery = z.infer<typeof SrsStatsQuerySchema>;

export const SrsStatsSchema = z.object({
  totalCards: z.number().int().nonnegative(),
  dueCards: z.number().int().nonnegative(),
  buriedCards: z.number().int().nonnegative(),
  suspendedCards: z.number().int().nonnegative(),
  cardsByState: z.object({
    new: z.number().int().nonnegative(),
    learning: z.number().int().nonnegative(),
    review: z.number().int().nonnegative(),
    relearning: z.number().int().nonnegative(),
  }),
  totalReviews: z.number().int().nonnegative(),
  scheduledReviews: z.number().int().nonnegative(),
  optimizationReady: z.boolean(),
  optimizationThreshold: z.number().int().positive(),
});
export type SrsStats = z.infer<typeof SrsStatsSchema>;
