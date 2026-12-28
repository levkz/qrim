import type {
  AnnotationKind,
  AnnotationOutboundLink,
  AnnotationTargetType,
  TextQuoteSelector,
} from '@qrim/shared';
import { index, integer, jsonb, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { z } from 'zod';

// ---------------------------------------------------------------------------
// Drizzle PostgreSQL Tables (snake_case columns via Drizzle casing bridge)
// ---------------------------------------------------------------------------

export const annotations = pgTable(
  'annotations',
  {
    id: uuid().primaryKey(),
    userId: text().notNull(),
    kind: text().$type<AnnotationKind>().notNull(),
    targetType: text().$type<AnnotationTargetType>().notNull(),
    targetId: text().notNull(),
    blockId: text(),
    selector: jsonb().$type<TextQuoteSelector | null>(),
    noteMarkdown: text(),
    outboundLinks: jsonb().$type<AnnotationOutboundLink[]>().notNull().default([]),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp({ withTimezone: true }),
  },
  (table) => [
    index('annotations_user_target_idx').on(table.userId, table.targetType, table.targetId),
    index('annotations_user_kind_idx').on(table.userId, table.kind),
    index('annotations_user_created_idx').on(table.userId, table.createdAt),
  ],
);

export const userCourseChapters = pgTable(
  'user_course_chapters',
  {
    id: uuid().primaryKey(),
    userId: text().notNull(),
    courseId: uuid().notNull(),
    afterUnitId: uuid(),
    slug: text().notNull(),
    title: text().notNull(),
    markdownSource: text().notNull().default(''),
    compiledDoc: jsonb().$type<Record<string, unknown>>().notNull(),
    position: integer().notNull().default(0),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp({ withTimezone: true }),
  },
  (table) => [
    index('user_course_chapters_user_course_idx').on(table.userId, table.courseId, table.position),
    index('user_course_chapters_user_slug_idx').on(table.userId, table.courseId, table.slug),
  ],
);

export type AnnotationRow = typeof annotations.$inferSelect;
export type NewAnnotationRow = typeof annotations.$inferInsert;
export type UserCourseChapterRow = typeof userCourseChapters.$inferSelect;
export type NewUserCourseChapterRow = typeof userCourseChapters.$inferInsert;

// ---------------------------------------------------------------------------
// Route Parameter Schemas
// ---------------------------------------------------------------------------

export const AnnotationIdParamSchema = z.object({
  id: z.string().uuid(),
});

export const CourseIdParamSchema = z.object({
  courseId: z.string().uuid(),
});

export const CourseChapterParamsSchema = z.object({
  courseId: z.string().uuid(),
  chapterId: z.string().uuid(),
});
