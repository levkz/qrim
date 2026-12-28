import { z } from 'zod';
import { createCursorPageSchema } from './pagination';

export const AnnotationKindSchema = z.enum(['bookmark', 'highlight', 'note']);
export type AnnotationKind = z.infer<typeof AnnotationKindSchema>;

export const AnnotationTargetTypeSchema = z.enum(['lesson', 'theory', 'sense', 'card']);
export type AnnotationTargetType = z.infer<typeof AnnotationTargetTypeSchema>;

export const TextQuoteSelectorSchema = z.object({
  exact: z.string().min(1).max(2000),
  prefix: z.string().max(500).optional(),
  suffix: z.string().max(500).optional(),
});
export type TextQuoteSelector = z.infer<typeof TextQuoteSelectorSchema>;

export const AnnotationOutboundLinkSchema = z.object({
  targetType: AnnotationTargetTypeSchema,
  targetId: z.string().trim().min(1).max(200),
  label: z.string().trim().max(200).optional(),
});
export type AnnotationOutboundLink = z.infer<typeof AnnotationOutboundLinkSchema>;

export const AnnotationSchema = z.object({
  id: z.string().uuid(),
  userId: z.string(),
  kind: AnnotationKindSchema,
  targetType: AnnotationTargetTypeSchema,
  targetId: z.string().min(1).max(200),
  blockId: z.string().min(2).max(80).nullable(),
  selector: TextQuoteSelectorSchema.nullable(),
  noteMarkdown: z.string().nullable(),
  outboundLinks: z.array(AnnotationOutboundLinkSchema),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type Annotation = z.infer<typeof AnnotationSchema>;

export const AnnotationPageSchema = createCursorPageSchema(AnnotationSchema);
export type AnnotationPage = z.infer<typeof AnnotationPageSchema>;

export const CreateAnnotationSchema = z.object({
  kind: AnnotationKindSchema,
  targetType: AnnotationTargetTypeSchema,
  targetId: z.string().trim().min(1).max(200),
  blockId: z.string().trim().min(2).max(80).nullable().optional(),
  selector: TextQuoteSelectorSchema.nullable().optional(),
  noteMarkdown: z.string().max(50_000).nullable().optional(),
  outboundLinks: z.array(AnnotationOutboundLinkSchema).max(50).optional(),
});
export type CreateAnnotationInput = z.infer<typeof CreateAnnotationSchema>;

export const UpdateAnnotationSchema = z.object({
  blockId: z.string().trim().min(2).max(80).nullable().optional(),
  selector: TextQuoteSelectorSchema.nullable().optional(),
  noteMarkdown: z.string().max(50_000).nullable().optional(),
  outboundLinks: z.array(AnnotationOutboundLinkSchema).max(50).optional(),
});
export type UpdateAnnotationInput = z.infer<typeof UpdateAnnotationSchema>;

export const AnnotationListQuerySchema = z.object({
  targetType: AnnotationTargetTypeSchema.optional(),
  targetId: z.string().trim().min(1).max(200).optional(),
  kind: AnnotationKindSchema.optional(),
  cursor: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});
export type AnnotationListQuery = z.infer<typeof AnnotationListQuerySchema>;

export const BacklinksQuerySchema = z.object({
  targetType: AnnotationTargetTypeSchema,
  targetId: z.string().trim().min(1).max(200),
  cursor: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});
export type BacklinksQuery = z.infer<typeof BacklinksQuerySchema>;

export const ChapterSlugSchema = z
  .string()
  .trim()
  .min(2)
  .max(120)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);

export const UserCourseChapterSchema = z.object({
  id: z.string().uuid(),
  userId: z.string(),
  courseId: z.string().uuid(),
  afterUnitId: z.string().uuid().nullable(),
  slug: z.string().min(2).max(120),
  title: z.string().min(1).max(160),
  markdownSource: z.string(),
  compiledDoc: z.record(z.string(), z.unknown()),
  position: z.number().int().nonnegative(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type UserCourseChapter = z.infer<typeof UserCourseChapterSchema>;

export const UserCourseChapterListSchema = z.object({
  items: z.array(UserCourseChapterSchema),
});
export type UserCourseChapterList = z.infer<typeof UserCourseChapterListSchema>;

export const CreateUserCourseChapterSchema = z.object({
  afterUnitId: z.string().uuid().nullable().optional(),
  slug: ChapterSlugSchema,
  title: z.string().trim().min(1).max(160),
  markdownSource: z.string().max(200_000).default(''),
  position: z.number().int().nonnegative().default(0),
});
export type CreateUserCourseChapterInput = z.infer<typeof CreateUserCourseChapterSchema>;

export const UpdateUserCourseChapterSchema = z.object({
  afterUnitId: z.string().uuid().nullable().optional(),
  slug: ChapterSlugSchema.optional(),
  title: z.string().trim().min(1).max(160).optional(),
  markdownSource: z.string().max(200_000).optional(),
  position: z.number().int().nonnegative().optional(),
});
export type UpdateUserCourseChapterInput = z.infer<typeof UpdateUserCourseChapterSchema>;
