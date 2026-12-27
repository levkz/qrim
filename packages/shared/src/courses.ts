import { z } from 'zod';
import { CefrLevelSchema, LicenseSchema } from './lexicon';
import { SkillTemplateSchema } from './srs';

/**
 * Valid identifier pattern for course block anchors (`{#block-id}`),
 * can-do IDs, and exercise IDs.
 */
export const BLOCK_ID_PATTERN = /^[a-z0-9][a-z0-9-_]{1,79}$/;

/** Schema for lowercase kebab-case course and unit slugs. */
export const CourseSlugSchema = z
  .string()
  .trim()
  .min(2)
  .max(80)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Slug must be lowercase kebab-case');

/** Schema for stable block, can-do, and exercise identifiers. */
export const CourseIdentifierSchema = z
  .string()
  .trim()
  .regex(
    BLOCK_ID_PATTERN,
    'Identifier must be 2–80 chars, start with lowercase alphanumeric, and use only a-z, 0-9, -, _',
  );

/** Schema for semantic version strings in `qrim.yaml`. */
export const CourseVersionSchema = z
  .string()
  .trim()
  .regex(
    /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/,
    'Version must be valid semver (e.g. 1.0.0)',
  );

/** CEFR "can-do" learning objective declared in `qrim.yaml`. */
export const CourseCanDoSchema = z.object({
  id: CourseIdentifierSchema,
  cefr: CefrLevelSchema,
  statement: z.string().trim().min(1).max(500),
});
export type CourseCanDo = z.infer<typeof CourseCanDoSchema>;

/** Unit entry declared in `qrim.yaml`. */
export const CourseUnitManifestSchema = z.object({
  slug: CourseSlugSchema,
  title: z.string().trim().min(1).max(160),
  description: z.string().trim().max(1000).optional(),
  lessons: z.array(z.string().trim().min(1).max(240)).default([]),
  theoryRefs: z.array(z.string().trim().min(1).max(240)).default([]),
  canDoIds: z.array(CourseIdentifierSchema).default([]),
  position: z.number().int().nonnegative().optional(),
});
export type CourseUnitManifest = z.infer<typeof CourseUnitManifestSchema>;

/**
 * Course manifest contract (`qrim.yaml`).
 * Cross-field invariants (unique can-do IDs, unique unit slugs, valid `canDoIds` refs)
 * are validated by `parseCourseManifest` in `@qrim/markdown` with YAML line context so this
 * schema remains a plain `ZodObject` compatible with `@hono/zod-openapi`.
 */
export const CourseManifestSchema = z.object({
  slug: CourseSlugSchema,
  version: CourseVersionSchema,
  title: z.string().trim().min(1).max(160),
  description: z.string().trim().max(2000).default(''),
  sourceLanguage: z.string().trim().min(2).max(32),
  targetLanguage: z.string().trim().min(2).max(32),
  cefrLevels: z.array(CefrLevelSchema).min(1),
  license: LicenseSchema,
  lexiconRevision: z.string().trim().min(1).max(120),
  canDos: z.array(CourseCanDoSchema).default([]),
  units: z.array(CourseUnitManifestSchema).min(1),
});
export type CourseManifest = z.infer<typeof CourseManifestSchema>;

const CourseExerciseBaseShape = {
  id: CourseIdentifierSchema,
  prompt: z.string().trim().min(1).max(2000),
  theoryRef: z.string().trim().min(1).max(240).optional(),
  canDoId: CourseIdentifierSchema.optional(),
  senseRef: z.string().trim().min(1).max(160).optional(),
  skill: SkillTemplateSchema.optional(),
  hints: z.array(z.string().trim().min(1).max(500)).default([]),
};

export const ClozeExerciseSpecSchema = z.object({
  ...CourseExerciseBaseShape,
  type: z.literal('cloze'),
  sentence: z
    .string()
    .trim()
    .min(1)
    .max(2000)
    .regex(/\{\{[^{}]+\}\}/, 'Cloze sentence must contain at least one {{answer}} blank'),
  acceptedAnswers: z.array(z.string().trim().min(1).max(500)).default([]),
});
export type ClozeExerciseSpec = z.infer<typeof ClozeExerciseSpecSchema>;

export const MultipleChoiceExerciseSpecSchema = z.object({
  ...CourseExerciseBaseShape,
  type: z.literal('multiple_choice'),
  options: z.array(z.string().trim().min(1).max(500)).min(2).max(10),
  correctIndex: z.number().int().nonnegative(),
  explanation: z.string().trim().max(1000).optional(),
});
export type MultipleChoiceExerciseSpec = z.infer<typeof MultipleChoiceExerciseSpecSchema>;

export const WordBankExerciseSpecSchema = z.object({
  ...CourseExerciseBaseShape,
  type: z.literal('word_bank'),
  tokens: z.array(z.string().trim().min(1).max(200)).min(1),
  answer: z.array(z.string().trim().min(1).max(200)).min(1),
});
export type WordBankExerciseSpec = z.infer<typeof WordBankExerciseSpecSchema>;

export const TypedExerciseSpecSchema = z.object({
  ...CourseExerciseBaseShape,
  type: z.literal('typed'),
  expectedAnswer: z.string().trim().min(1).max(500),
  acceptedAnswers: z.array(z.string().trim().min(1).max(500)).default([]),
  accentMode: z.enum(['approximate', 'strict']).default('approximate'),
});
export type TypedExerciseSpec = z.infer<typeof TypedExerciseSpecSchema>;

/** Discriminated union of built-in declarative course exercise specs. */
export const CourseExerciseSpecSchema = z.discriminatedUnion('type', [
  ClozeExerciseSpecSchema,
  MultipleChoiceExerciseSpecSchema,
  WordBankExerciseSpecSchema,
  TypedExerciseSpecSchema,
]);
export type CourseExerciseSpec = z.infer<typeof CourseExerciseSpecSchema>;

/** Payload accepted by the course bundle upload compiler endpoint. */
export const CourseBundleUploadSchema = z.object({
  manifestYaml: z.string().min(1).max(200_000),
  files: z.record(z.string().min(1), z.string()),
});
export type CourseBundleUpload = z.infer<typeof CourseBundleUploadSchema>;
