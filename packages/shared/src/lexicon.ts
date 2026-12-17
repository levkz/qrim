import { z } from 'zod';
import { createCursorPageSchema } from './pagination';

/** Normalize Unicode text to NFC and trim surrounding whitespace. */
export function normalizeNfc(text: string): string {
  return text.normalize('NFC').trim();
}

export const CefrLevelSchema = z.enum(['A1', 'A2', 'B1', 'B2', 'C1', 'C2']);
export type CefrLevel = z.infer<typeof CefrLevelSchema>;

export const PartOfSpeechSchema = z.enum([
  'noun',
  'verb',
  'adjective',
  'adverb',
  'pronoun',
  'preposition',
  'conjunction',
  'interjection',
  'determiner',
  'collocation',
  'phrase',
  'particle',
  'other',
]);
export type PartOfSpeech = z.infer<typeof PartOfSpeechSchema>;

export const LicenseSchema = z.enum([
  'CC-BY-SA-4.0',
  'CC-BY-4.0',
  'CC-BY-2.0',
  'CC0-1.0',
  'proprietary',
]);
export type License = z.infer<typeof LicenseSchema>;

export const ProvenanceSchema = z.enum([
  'human',
  'tatoeba',
  'wikidata',
  'wiktionary',
  'course',
  'crds_import',
  'ai_unverified',
]);
export type Provenance = z.infer<typeof ProvenanceSchema>;

export const LanguageSchema = z.object({
  id: z.string().uuid(),
  bcp47Code: z.string().min(2).max(32),
  variety: z.string().max(64),
  script: z.string().max(32),
  name: z.string().min(1).max(120),
  nativeName: z.string().max(120).nullable(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type Language = z.infer<typeof LanguageSchema>;

export const CreateLanguageSchema = z.object({
  bcp47Code: z.string().trim().min(2).max(32),
  variety: z.string().trim().max(64).default(''),
  script: z.string().trim().max(32).default(''),
  name: z.string().trim().min(1).max(120),
  nativeName: z.string().trim().min(1).max(120).nullable().optional(),
});
export type CreateLanguageInput = z.infer<typeof CreateLanguageSchema>;

export const ConceptSchema = z.object({
  id: z.string().uuid(),
  slug: z.string().min(1).max(120).nullable(),
  domainNote: z.string().max(500).nullable(),
  createdAt: z.string().datetime(),
});
export type Concept = z.infer<typeof ConceptSchema>;

export const CreateConceptSchema = z.object({
  slug: z.string().trim().min(1).max(120).nullable().optional(),
  domainNote: z.string().trim().max(500).nullable().optional(),
});
export type CreateConceptInput = z.infer<typeof CreateConceptSchema>;

export const FormSchema = z.object({
  id: z.string().uuid(),
  lexemeId: z.string().uuid(),
  surface: z.string().min(1),
  features: z.record(z.string(), z.string()),
  createdAt: z.string().datetime(),
});
export type Form = z.infer<typeof FormSchema>;

export const CreateFormSchema = z.object({
  surface: z.string().trim().min(1).max(200),
  features: z.record(z.string(), z.string()).default({}),
});
export type CreateFormInput = z.infer<typeof CreateFormSchema>;

export const ExampleSchema = z.object({
  id: z.string().uuid(),
  languageId: z.string().uuid(),
  text: z.string().min(1),
  translation: z.string().nullable(),
  provenance: ProvenanceSchema,
  license: LicenseSchema,
  createdAt: z.string().datetime(),
});
export type Example = z.infer<typeof ExampleSchema>;

export const CreateExampleSchema = z.object({
  text: z.string().trim().min(1).max(1000),
  translation: z.string().trim().max(1000).nullable().optional(),
  provenance: ProvenanceSchema.default('human'),
  license: LicenseSchema.default('CC-BY-SA-4.0'),
});
export type CreateExampleInput = z.infer<typeof CreateExampleSchema>;

export const PronunciationSchema = z.object({
  id: z.string().uuid(),
  lexemeId: z.string().uuid().nullable(),
  formId: z.string().uuid().nullable(),
  ipa: z.string().nullable(),
  variety: z.string().nullable(),
  speakerId: z.string().nullable(),
  audioUrl: z.string().url().nullable(),
  createdAt: z.string().datetime(),
});
export type Pronunciation = z.infer<typeof PronunciationSchema>;

export const CreatePronunciationSchema = z.object({
  ipa: z.string().trim().min(1).max(200).nullable().optional(),
  variety: z.string().trim().max(64).nullable().optional(),
  speakerId: z.string().trim().max(64).nullable().optional(),
  audioUrl: z.string().url().nullable().optional(),
});
export type CreatePronunciationInput = z.infer<typeof CreatePronunciationSchema>;

export const SenseSchema = z.object({
  id: z.string().uuid(),
  lexemeId: z.string().uuid(),
  conceptId: z.string().uuid().nullable(),
  gloss: z.string().min(1),
  register: z.string().nullable(),
  cefr: CefrLevelSchema.nullable(),
  frequencyRank: z.number().int().positive().nullable(),
  attributes: z.record(z.string(), z.unknown()),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type Sense = z.infer<typeof SenseSchema>;

export const CreateSenseSchema = z.object({
  conceptId: z.string().uuid().nullable().optional(),
  conceptSlug: z.string().trim().min(1).max(120).optional(),
  gloss: z.string().trim().min(1).max(500),
  register: z.string().trim().max(64).nullable().optional(),
  cefr: CefrLevelSchema.nullable().optional(),
  frequencyRank: z.number().int().positive().nullable().optional(),
  attributes: z.record(z.string(), z.unknown()).default({}),
  examples: z.array(CreateExampleSchema).default([]),
});
export type CreateSenseInput = z.infer<typeof CreateSenseSchema>;

export const LexemeSchema = z.object({
  id: z.string().uuid(),
  languageId: z.string().uuid(),
  lemma: z.string().min(1),
  pos: PartOfSpeechSchema,
  attributes: z.record(z.string(), z.unknown()),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type Lexeme = z.infer<typeof LexemeSchema>;

export const CreateLexemeSchema = z.object({
  languageId: z.string().uuid(),
  lemma: z.string().trim().min(1).max(200),
  pos: PartOfSpeechSchema,
  attributes: z.record(z.string(), z.unknown()).default({}),
  forms: z.array(CreateFormSchema).default([]),
  senses: z.array(CreateSenseSchema).min(1),
  pronunciations: z.array(CreatePronunciationSchema).default([]),
});
export type CreateLexemeInput = z.infer<typeof CreateLexemeSchema>;

export const LexemeWithDetailsSchema = LexemeSchema.extend({
  forms: z.array(FormSchema),
  senses: z.array(SenseSchema),
  pronunciations: z.array(PronunciationSchema),
});
export type LexemeWithDetails = z.infer<typeof LexemeWithDetailsSchema>;

export const SenseSummarySchema = z.object({
  sense: SenseSchema,
  lexeme: LexemeSchema,
  language: LanguageSchema,
});
export type SenseSummary = z.infer<typeof SenseSummarySchema>;

export const SenseDetailSchema = z.object({
  sense: SenseSchema,
  lexeme: LexemeSchema,
  language: LanguageSchema,
  forms: z.array(FormSchema),
  concept: ConceptSchema.nullable(),
  synonyms: z.array(SenseSummarySchema),
  examples: z.array(ExampleSchema),
  pronunciations: z.array(PronunciationSchema),
});
export type SenseDetail = z.infer<typeof SenseDetailSchema>;

export const ConceptDetailSchema = z.object({
  concept: ConceptSchema,
  senses: z.array(SenseSummarySchema),
});
export type ConceptDetail = z.infer<typeof ConceptDetailSchema>;

export const LexiconSearchQuerySchema = z.object({
  q: z.string().trim().max(120).optional(),
  languageId: z.string().uuid().optional(),
  bcp47Code: z.string().trim().min(2).max(32).optional(),
  pos: PartOfSpeechSchema.optional(),
  cefr: CefrLevelSchema.optional(),
  cursor: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});
export type LexiconSearchQuery = z.infer<typeof LexiconSearchQuerySchema>;

export const SensePageSchema = createCursorPageSchema(SenseSummarySchema);
export type SensePage = z.infer<typeof SensePageSchema>;
