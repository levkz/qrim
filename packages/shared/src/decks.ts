import { z } from 'zod';
import { CardFacetsSchema, FacetAggregateSchema, type SmartTagAst } from './facets';
import { createCursorPageSchema } from './pagination';
import { EnrollDirectionSpecSchema } from './srs';

export const DeckSchema = z.object({
  id: z.string().uuid(),
  userId: z.string(),
  languageCode: z.string().min(2).max(32),
  title: z.string().min(1).max(160),
  description: z.string().max(1000),
  isPublic: z.boolean(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type Deck = z.infer<typeof DeckSchema>;

export const DeckDetailSchema = DeckSchema.extend({
  facets: z.array(FacetAggregateSchema),
  cardCount: z.number().int().nonnegative(),
});
export type DeckDetail = z.infer<typeof DeckDetailSchema>;

export const CreateDeckSchema = z.object({
  languageCode: z.string().trim().min(2).max(32),
  title: z.string().trim().min(1).max(160),
  description: z.string().trim().max(1000).default(''),
  isPublic: z.boolean().default(false),
});
export type CreateDeckInput = z.infer<typeof CreateDeckSchema>;

export const UpdateDeckSchema = z.object({
  languageCode: z.string().trim().min(2).max(32).optional(),
  title: z.string().trim().min(1).max(160).optional(),
  description: z.string().trim().max(1000).optional(),
  isPublic: z.boolean().optional(),
});
export type UpdateDeckInput = z.infer<typeof UpdateDeckSchema>;

export const DeckPageSchema = createCursorPageSchema(DeckSchema);
export type DeckPage = z.infer<typeof DeckPageSchema>;

export const DeckCardSchema = z.object({
  id: z.string().uuid(),
  deckId: z.string().uuid(),
  senseId: z.string().uuid().nullable(),
  front: z.string().min(1),
  back: z.string().min(1),
  acceptedAnswers: z.array(z.string()),
  facets: CardFacetsSchema,
  position: z.number().int().nonnegative(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type DeckCard = z.infer<typeof DeckCardSchema>;

export const CreateDeckCardSchema = z.object({
  senseId: z.string().uuid().nullable().optional(),
  front: z.string().trim().min(1).max(500),
  back: z.string().trim().min(1).max(500),
  acceptedAnswers: z.array(z.string().trim().min(1).max(500)).default([]),
  facets: CardFacetsSchema.default({ topics: [], grammar: [], userTags: [] }),
  position: z.number().int().nonnegative().optional(),
  enrollSrs: z.boolean().default(true),
});
export type CreateDeckCardInput = z.infer<typeof CreateDeckCardSchema>;

export const UpdateDeckCardSchema = z.object({
  senseId: z.string().uuid().nullable().optional(),
  front: z.string().trim().min(1).max(500).optional(),
  back: z.string().trim().min(1).max(500).optional(),
  acceptedAnswers: z.array(z.string().trim().min(1).max(500)).optional(),
  facets: CardFacetsSchema.optional(),
  position: z.number().int().nonnegative().optional(),
});
export type UpdateDeckCardInput = z.infer<typeof UpdateDeckCardSchema>;

export const DeckCardPageSchema = createCursorPageSchema(DeckCardSchema);
export type DeckCardPage = z.infer<typeof DeckCardPageSchema>;

export const SmartTagSchema = z.object({
  id: z.string().uuid(),
  userId: z.string(),
  name: z.string().min(1).max(100),
  query: z.string().min(1).max(500),
  parsedAst: z.record(z.string(), z.unknown()) as unknown as z.ZodType<SmartTagAst>,
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type SmartTag = z.infer<typeof SmartTagSchema>;

export const CreateSmartTagSchema = z.object({
  name: z.string().trim().min(1).max(100),
  query: z.string().trim().min(1).max(500),
});
export type CreateSmartTagInput = z.infer<typeof CreateSmartTagSchema>;

export const CrdsImportRequestSchema = z.object({
  yaml: z.string().min(1).max(500_000),
  title: z.string().trim().min(1).max(160).optional(),
  languageCode: z.string().trim().min(2).max(32).optional(),
  isPublic: z.boolean().default(false),
  enrollSrs: z.boolean().default(true),
});
export type CrdsImportRequest = z.infer<typeof CrdsImportRequestSchema>;

export const CrdsImportResponseSchema = z.object({
  deck: DeckDetailSchema,
  importedCount: z.number().int().nonnegative(),
  expandedVariantsCount: z.number().int().nonnegative(),
});
export type CrdsImportResponse = z.infer<typeof CrdsImportResponseSchema>;

export const EnrollDeckRequestSchema = z.object({
  desiredRetention: z.number().min(0.7).max(0.99).optional(),
  templates: z.array(EnrollDirectionSpecSchema).min(1).max(6).optional(),
});
export type EnrollDeckRequest = z.infer<typeof EnrollDeckRequestSchema>;

export const EnrollDeckResponseSchema = z.object({
  deckId: z.string().uuid(),
  totalDeckCards: z.number().int().nonnegative(),
  createdSrsCardsCount: z.number().int().nonnegative(),
});
export type EnrollDeckResponse = z.infer<typeof EnrollDeckResponseSchema>;
