import type { ExtractedBlock, ProseMirrorNodeJson } from '@qrim/markdown';
import {
  CefrLevelSchema,
  type CourseExerciseSpec,
  CourseExerciseSpecSchema,
  type CourseManifest,
  CourseManifestSchema,
  LicenseSchema,
  SrsCardSchema,
  createCursorPageSchema,
} from '@qrim/shared';
import {
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { z } from 'zod';

// ---------------------------------------------------------------------------
// Drizzle PostgreSQL Tables (snake_case columns via Drizzle casing bridge)
// ---------------------------------------------------------------------------

export const courses = pgTable(
  'courses',
  {
    id: uuid().primaryKey(),
    slug: text().notNull().unique(),
    title: text().notNull(),
    description: text().notNull().default(''),
    sourceLanguage: text().notNull(),
    targetLanguage: text().notNull(),
    cefrLevels: text().array().notNull().default([]),
    license: text().notNull(),
    activeRevisionId: uuid(),
    authorUserId: text(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp({ withTimezone: true }),
  },
  (table) => [index('courses_target_lang_idx').on(table.targetLanguage)],
);

export const courseRevisions = pgTable(
  'course_revisions',
  {
    id: uuid().primaryKey(),
    courseId: uuid()
      .notNull()
      .references(() => courses.id, { onDelete: 'cascade' }),
    version: text().notNull(),
    contentHash: text().notNull(),
    manifest: jsonb().$type<CourseManifest>().notNull(),
    lexiconRevision: text().notNull(),
    createdByUserId: text(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('course_revisions_course_idx').on(table.courseId, table.createdAt),
    index('course_revisions_course_hash_idx').on(table.courseId, table.contentHash),
  ],
);

export const courseCanDos = pgTable(
  'course_can_dos',
  {
    id: uuid().primaryKey(),
    revisionId: uuid()
      .notNull()
      .references(() => courseRevisions.id, { onDelete: 'cascade' }),
    canDoKey: text().notNull(),
    cefr: text().notNull(),
    statement: text().notNull(),
    position: integer().notNull().default(0),
  },
  (table) => [uniqueIndex('course_can_dos_rev_key_uidx').on(table.revisionId, table.canDoKey)],
);

export const courseUnits = pgTable(
  'course_units',
  {
    id: uuid().primaryKey(),
    revisionId: uuid()
      .notNull()
      .references(() => courseRevisions.id, { onDelete: 'cascade' }),
    slug: text().notNull(),
    title: text().notNull(),
    description: text().notNull().default(''),
    canDoIds: text().array().notNull().default([]),
    position: integer().notNull().default(0),
  },
  (table) => [uniqueIndex('course_units_rev_slug_uidx').on(table.revisionId, table.slug)],
);

export const courseLessons = pgTable(
  'course_lessons',
  {
    id: uuid().primaryKey(),
    revisionId: uuid()
      .notNull()
      .references(() => courseRevisions.id, { onDelete: 'cascade' }),
    unitId: uuid()
      .notNull()
      .references(() => courseUnits.id, { onDelete: 'cascade' }),
    slug: text().notNull(),
    filePath: text().notNull(),
    title: text().notNull(),
    position: integer().notNull().default(0),
    markdownSource: text().notNull(),
    compiledDoc: jsonb().$type<ProseMirrorNodeJson>().notNull(),
    blockIds: jsonb().$type<ExtractedBlock[]>().notNull().default([]),
    theoryRefs: text().array().notNull().default([]),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('course_lessons_rev_slug_uidx').on(table.revisionId, table.slug),
    index('course_lessons_unit_pos_idx').on(table.unitId, table.position),
  ],
);

export const theoryNodes = pgTable(
  'theory_nodes',
  {
    id: uuid().primaryKey(),
    revisionId: uuid()
      .notNull()
      .references(() => courseRevisions.id, { onDelete: 'cascade' }),
    slug: text().notNull(),
    filePath: text().notNull(),
    title: text().notNull(),
    markdownSource: text().notNull(),
    compiledDoc: jsonb().$type<ProseMirrorNodeJson>().notNull(),
    blockIds: jsonb().$type<ExtractedBlock[]>().notNull().default([]),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex('theory_nodes_rev_slug_uidx').on(table.revisionId, table.slug)],
);

export const courseExercises = pgTable(
  'course_exercises',
  {
    id: uuid().primaryKey(),
    revisionId: uuid()
      .notNull()
      .references(() => courseRevisions.id, { onDelete: 'cascade' }),
    lessonId: uuid()
      .notNull()
      .references(() => courseLessons.id, { onDelete: 'cascade' }),
    exerciseKey: text().notNull(),
    theoryNodeId: uuid().references(() => theoryNodes.id, { onDelete: 'set null' }),
    canDoId: uuid().references(() => courseCanDos.id, { onDelete: 'set null' }),
    senseRef: text(),
    spec: jsonb().$type<CourseExerciseSpec>().notNull(),
    position: integer().notNull().default(0),
  },
  (table) => [
    uniqueIndex('course_exercises_rev_key_uidx').on(table.revisionId, table.exerciseKey),
    index('course_exercises_lesson_idx').on(table.lessonId),
    index('course_exercises_theory_idx').on(table.theoryNodeId),
    index('course_exercises_cando_idx').on(table.canDoId),
  ],
);

export const userLessonProgress = pgTable(
  'user_lesson_progress',
  {
    id: uuid().primaryKey(),
    userId: text().notNull(),
    courseId: uuid()
      .notNull()
      .references(() => courses.id, { onDelete: 'cascade' }),
    lessonId: uuid()
      .notNull()
      .references(() => courseLessons.id, { onDelete: 'cascade' }),
    attemptedExerciseIds: jsonb().$type<string[]>().notNull().default([]),
    walkthroughCompletedAt: timestamp({ withTimezone: true }),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('user_lesson_progress_user_lesson_uidx').on(table.userId, table.lessonId),
    index('user_lesson_progress_user_course_idx').on(table.userId, table.courseId),
  ],
);

export type CourseRow = typeof courses.$inferSelect;
export type NewCourseRow = typeof courses.$inferInsert;
export type CourseRevisionRow = typeof courseRevisions.$inferSelect;
export type NewCourseRevisionRow = typeof courseRevisions.$inferInsert;
export type CourseCanDoRow = typeof courseCanDos.$inferSelect;
export type NewCourseCanDoRow = typeof courseCanDos.$inferInsert;
export type CourseUnitRow = typeof courseUnits.$inferSelect;
export type NewCourseUnitRow = typeof courseUnits.$inferInsert;
export type CourseLessonRow = typeof courseLessons.$inferSelect;
export type NewCourseLessonRow = typeof courseLessons.$inferInsert;
export type TheoryNodeRow = typeof theoryNodes.$inferSelect;
export type NewTheoryNodeRow = typeof theoryNodes.$inferInsert;
export type CourseExerciseRow = typeof courseExercises.$inferSelect;
export type NewCourseExerciseRow = typeof courseExercises.$inferInsert;
export type UserLessonProgressRow = typeof userLessonProgress.$inferSelect;
export type NewUserLessonProgressRow = typeof userLessonProgress.$inferInsert;

// ---------------------------------------------------------------------------
// Zod OpenAPI DTOs
// ---------------------------------------------------------------------------

export const CompetenceStatusSchema = z.enum([
  'not_started',
  'in_progress',
  'covered',
  'demonstrated',
]);
export type CompetenceStatus = z.infer<typeof CompetenceStatusSchema>;

export const CourseDiagnosticSchema = z.object({
  code: z.string(),
  message: z.string(),
  severity: z.enum(['error', 'warning']),
  file: z.string().optional(),
  line: z.number().int().positive().optional(),
  column: z.number().int().positive().optional(),
  path: z.string().optional(),
  blockId: z.string().optional(),
  ref: z.string().optional(),
});
export type CourseDiagnostic = z.infer<typeof CourseDiagnosticSchema>;

export const ExtractedBlockDtoSchema = z.object({
  blockId: z.string(),
  explicit: z.boolean(),
  kind: z.enum([
    'heading',
    'paragraph',
    'blockquote',
    'bullet-list',
    'ordered-list',
    'list-item',
    'code-block',
    'table',
    'audio',
    'exercise',
    'directive',
  ]),
  line: z.number().int().positive(),
  text: z.string(),
});

// Flat record schema keeps OpenAPI 3.1 emission non-recursive.
export const CompiledDocSchema = z.record(z.string(), z.unknown());

export const CourseSummarySchema = z.object({
  id: z.string().uuid(),
  slug: z.string(),
  title: z.string(),
  description: z.string(),
  sourceLanguage: z.string(),
  targetLanguage: z.string(),
  cefrLevels: z.array(CefrLevelSchema),
  license: LicenseSchema,
  activeRevisionId: z.string().uuid().nullable(),
  authorUserId: z.string().nullable(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type CourseSummary = z.infer<typeof CourseSummarySchema>;

export const CourseListQuerySchema = z.object({
  targetLanguage: z.string().trim().min(2).max(32).optional(),
  cursor: z.string().uuid().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});
export type CourseListQuery = z.infer<typeof CourseListQuerySchema>;

export const CourseListPageSchema = createCursorPageSchema(CourseSummarySchema);
export type CourseListPage = z.infer<typeof CourseListPageSchema>;

export const CourseRevisionSummarySchema = z.object({
  id: z.string().uuid(),
  courseId: z.string().uuid(),
  version: z.string(),
  contentHash: z.string(),
  lexiconRevision: z.string(),
  createdAt: z.string().datetime(),
});
export type CourseRevisionSummary = z.infer<typeof CourseRevisionSummarySchema>;

export const CompiledCourseRevisionResponseSchema = z.object({
  course: CourseSummarySchema,
  revision: CourseRevisionSummarySchema.extend({
    manifest: CourseManifestSchema,
  }),
  counts: z.object({
    canDos: z.number().int().nonnegative(),
    units: z.number().int().nonnegative(),
    lessons: z.number().int().nonnegative(),
    theoryNodes: z.number().int().nonnegative(),
    exercises: z.number().int().nonnegative(),
  }),
  warnings: z.array(CourseDiagnosticSchema),
});
export type CompiledCourseRevisionResponse = z.infer<typeof CompiledCourseRevisionResponseSchema>;

export const CourseCanDoDtoSchema = z.object({
  id: z.string().uuid(),
  canDoKey: z.string(),
  cefr: CefrLevelSchema,
  statement: z.string(),
  position: z.number().int().nonnegative(),
});
export type CourseCanDoDto = z.infer<typeof CourseCanDoDtoSchema>;

export const CourseLessonSummarySchema = z.object({
  id: z.string().uuid(),
  slug: z.string(),
  title: z.string(),
  filePath: z.string(),
  position: z.number().int().nonnegative(),
  theoryRefs: z.array(z.string()),
  exerciseCount: z.number().int().nonnegative(),
  blockCount: z.number().int().nonnegative(),
});
export type CourseLessonSummary = z.infer<typeof CourseLessonSummarySchema>;

export const CourseUnitTreeSchema = z.object({
  id: z.string().uuid(),
  slug: z.string(),
  title: z.string(),
  description: z.string(),
  canDoIds: z.array(z.string()),
  position: z.number().int().nonnegative(),
  lessons: z.array(CourseLessonSummarySchema),
});
export type CourseUnitTree = z.infer<typeof CourseUnitTreeSchema>;

export const TheoryNodeSummarySchema = z.object({
  id: z.string().uuid(),
  slug: z.string(),
  title: z.string(),
  filePath: z.string(),
  blockCount: z.number().int().nonnegative(),
  exerciseCount: z.number().int().nonnegative(),
});
export type TheoryNodeSummary = z.infer<typeof TheoryNodeSummarySchema>;

export const CourseTreeResponseSchema = z.object({
  course: CourseSummarySchema,
  revision: CourseRevisionSummarySchema,
  canDos: z.array(CourseCanDoDtoSchema),
  units: z.array(CourseUnitTreeSchema),
  theoryNodes: z.array(TheoryNodeSummarySchema),
});
export type CourseTreeResponse = z.infer<typeof CourseTreeResponseSchema>;

export const TheoryLinkPreviewSchema = z.object({
  id: z.string().uuid(),
  slug: z.string(),
  title: z.string(),
  filePath: z.string(),
});
export type TheoryLinkPreview = z.infer<typeof TheoryLinkPreviewSchema>;

export const CourseExerciseDetailSchema = z.object({
  id: z.string().uuid(),
  exerciseKey: z.string(),
  lessonId: z.string().uuid(),
  position: z.number().int().nonnegative(),
  senseRef: z.string().nullable(),
  canDoKey: z.string().nullable(),
  theory: TheoryLinkPreviewSchema.nullable(),
  spec: CourseExerciseSpecSchema,
});
export type CourseExerciseDetail = z.infer<typeof CourseExerciseDetailSchema>;

export const CourseRefHeaderSchema = z.object({
  id: z.string().uuid(),
  slug: z.string(),
  title: z.string(),
  sourceLanguage: z.string(),
  targetLanguage: z.string(),
});

export const RevisionRefHeaderSchema = z.object({
  id: z.string().uuid(),
  version: z.string(),
  contentHash: z.string(),
  lexiconRevision: z.string(),
});

export const CourseLessonDetailSchema = z.object({
  course: CourseRefHeaderSchema,
  revision: RevisionRefHeaderSchema,
  unit: z.object({
    id: z.string().uuid(),
    slug: z.string(),
    title: z.string(),
    position: z.number().int().nonnegative(),
    canDoIds: z.array(z.string()),
  }),
  lesson: z.object({
    id: z.string().uuid(),
    slug: z.string(),
    title: z.string(),
    filePath: z.string(),
    position: z.number().int().nonnegative(),
    markdownSource: z.string(),
    compiledDoc: CompiledDocSchema,
    blockIds: z.array(ExtractedBlockDtoSchema),
    theoryRefs: z.array(z.string()),
  }),
  linkedTheoryNodes: z.array(TheoryLinkPreviewSchema),
  exercises: z.array(CourseExerciseDetailSchema),
});
export type CourseLessonDetail = z.infer<typeof CourseLessonDetailSchema>;

export const TheoryLinkedExerciseSchema = z.object({
  id: z.string().uuid(),
  exerciseKey: z.string(),
  lessonId: z.string().uuid(),
  lessonSlug: z.string(),
  lessonTitle: z.string(),
  unitSlug: z.string(),
  unitTitle: z.string(),
  position: z.number().int().nonnegative(),
  senseRef: z.string().nullable(),
  canDoKey: z.string().nullable(),
  spec: CourseExerciseSpecSchema,
});
export type TheoryLinkedExercise = z.infer<typeof TheoryLinkedExerciseSchema>;

export const TheoryNodeDetailSchema = z.object({
  course: CourseRefHeaderSchema,
  revision: RevisionRefHeaderSchema,
  theory: z.object({
    id: z.string().uuid(),
    slug: z.string(),
    title: z.string(),
    filePath: z.string(),
    markdownSource: z.string(),
    compiledDoc: CompiledDocSchema,
    blockIds: z.array(ExtractedBlockDtoSchema),
  }),
  exercises: z.array(TheoryLinkedExerciseSchema),
  referencedByLessons: z.array(
    z.object({
      id: z.string().uuid(),
      slug: z.string(),
      title: z.string(),
      unitSlug: z.string(),
      unitTitle: z.string(),
    }),
  ),
});
export type TheoryNodeDetail = z.infer<typeof TheoryNodeDetailSchema>;

export const RecordLessonProgressSchema = z.object({
  attemptedExerciseIds: z.array(z.string().trim().min(1).max(120)).default([]),
  walkthroughCompleted: z.boolean().optional(),
  enrollSrs: z.boolean().default(false),
  desiredRetention: z.number().min(0.7).max(0.99).optional(),
});
export type RecordLessonProgressInput = z.infer<typeof RecordLessonProgressSchema>;

export const LessonProgressResponseSchema = z.object({
  courseId: z.string().uuid(),
  revisionId: z.string().uuid(),
  lessonId: z.string().uuid(),
  lessonSlug: z.string(),
  attemptedExerciseIds: z.array(z.string()),
  walkthroughCompletedAt: z.string().datetime().nullable(),
  enrolledCardCount: z.number().int().nonnegative(),
  enrolledCards: z.array(SrsCardSchema),
  status: CompetenceStatusSchema,
});
export type LessonProgressResponse = z.infer<typeof LessonProgressResponseSchema>;

export const LessonCompetenceSchema = z.object({
  lessonId: z.string().uuid(),
  lessonSlug: z.string(),
  lessonTitle: z.string(),
  unitSlug: z.string(),
  status: CompetenceStatusSchema,
  walkthroughCompleted: z.boolean(),
  walkthroughCompletedAt: z.string().datetime().nullable(),
  attemptedExerciseIds: z.array(z.string()),
  attemptedExerciseCount: z.number().int().nonnegative(),
  totalExerciseCount: z.number().int().nonnegative(),
  demonstratedSrsCount: z.number().int().nonnegative(),
  totalSrsCount: z.number().int().nonnegative(),
});
export type LessonCompetence = z.infer<typeof LessonCompetenceSchema>;

export const CanDoCompetenceSchema = z.object({
  id: z.string().uuid(),
  canDoKey: z.string(),
  cefr: CefrLevelSchema,
  statement: z.string(),
  status: CompetenceStatusSchema,
  lessonSlugs: z.array(z.string()),
  attemptedExerciseCount: z.number().int().nonnegative(),
  totalExerciseCount: z.number().int().nonnegative(),
  demonstratedSrsCount: z.number().int().nonnegative(),
  totalSrsCount: z.number().int().nonnegative(),
});
export type CanDoCompetence = z.infer<typeof CanDoCompetenceSchema>;

export const CompetenceCountsSchema = z.object({
  not_started: z.number().int().nonnegative(),
  in_progress: z.number().int().nonnegative(),
  covered: z.number().int().nonnegative(),
  demonstrated: z.number().int().nonnegative(),
});

export const CourseCompetenceResponseSchema = z.object({
  courseId: z.string().uuid(),
  courseSlug: z.string(),
  revisionId: z.string().uuid(),
  version: z.string(),
  summary: z.object({
    lessonCounts: CompetenceCountsSchema,
    canDoCounts: CompetenceCountsSchema,
  }),
  lessons: z.array(LessonCompetenceSchema),
  canDos: z.array(CanDoCompetenceSchema),
});
export type CourseCompetenceResponse = z.infer<typeof CourseCompetenceResponseSchema>;
