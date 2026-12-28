import type {
  AnnotationKind,
  AnnotationOutboundLink,
  AnnotationTargetType,
  TextQuoteSelector,
} from '@qrim/shared';
import { and, asc, desc, eq, isNull, lt, or, sql } from 'drizzle-orm';
import type { Database } from '../../db/client';
import {
  type AnnotationRow,
  type NewAnnotationRow,
  type NewUserCourseChapterRow,
  type UserCourseChapterRow,
  annotations,
  userCourseChapters,
} from './schema';

export type DbExecutor = Database | Parameters<Parameters<Database['transaction']>[0]>[0];

export interface AnnotationListFilter {
  readonly userId: string;
  readonly targetType?: AnnotationTargetType;
  readonly targetId?: string;
  readonly kind?: AnnotationKind;
  readonly cursor?: { readonly createdAt: Date; readonly id: string } | null;
  readonly limit: number;
}

export interface BacklinksFilter {
  readonly userId: string;
  readonly targetType: AnnotationTargetType;
  readonly targetId: string;
  readonly cursor?: { readonly createdAt: Date; readonly id: string } | null;
  readonly limit: number;
}

export interface AnnotationUpdatePatch {
  readonly blockId?: string | null;
  readonly selector?: TextQuoteSelector | null;
  readonly noteMarkdown?: string | null;
  readonly outboundLinks?: AnnotationOutboundLink[];
}

export interface ChapterUpdatePatch {
  readonly afterUnitId?: string | null;
  readonly slug?: string;
  readonly title?: string;
  readonly markdownSource?: string;
  readonly compiledDoc?: Record<string, unknown>;
  readonly position?: number;
}

export interface AnnotationsRepository {
  createAnnotation(db: DbExecutor, input: NewAnnotationRow): Promise<AnnotationRow>;
  findAnnotationById(db: DbExecutor, id: string): Promise<AnnotationRow | null>;
  listAnnotations(db: DbExecutor, filter: AnnotationListFilter): Promise<AnnotationRow[]>;
  listAllUserAnnotations(db: DbExecutor, userId: string): Promise<AnnotationRow[]>;
  listBacklinks(db: DbExecutor, filter: BacklinksFilter): Promise<AnnotationRow[]>;
  updateAnnotation(
    db: DbExecutor,
    id: string,
    patch: AnnotationUpdatePatch,
  ): Promise<AnnotationRow | null>;
  softDeleteAnnotation(db: DbExecutor, id: string): Promise<boolean>;

  createChapter(db: DbExecutor, input: NewUserCourseChapterRow): Promise<UserCourseChapterRow>;
  findChapterById(db: DbExecutor, id: string): Promise<UserCourseChapterRow | null>;
  findChapterBySlug(
    db: DbExecutor,
    userId: string,
    courseId: string,
    slug: string,
  ): Promise<UserCourseChapterRow | null>;
  listChaptersByCourse(
    db: DbExecutor,
    userId: string,
    courseId: string,
  ): Promise<UserCourseChapterRow[]>;
  listAllUserChapters(db: DbExecutor, userId: string): Promise<UserCourseChapterRow[]>;
  updateChapter(
    db: DbExecutor,
    id: string,
    patch: ChapterUpdatePatch,
  ): Promise<UserCourseChapterRow | null>;
  softDeleteChapter(db: DbExecutor, id: string): Promise<boolean>;
}

export function createAnnotationsRepository(): AnnotationsRepository {
  return {
    async createAnnotation(db, input) {
      const rows = await db.insert(annotations).values(input).returning();
      const row = rows[0];
      if (!row) {
        throw new Error('Failed to insert annotation row');
      }
      return row;
    },

    async findAnnotationById(db, id) {
      const rows = await db
        .select()
        .from(annotations)
        .where(and(eq(annotations.id, id), isNull(annotations.deletedAt)))
        .limit(1);
      return rows[0] ?? null;
    },

    async listAnnotations(db, filter) {
      const conditions = [eq(annotations.userId, filter.userId), isNull(annotations.deletedAt)];

      if (filter.targetType !== undefined) {
        conditions.push(eq(annotations.targetType, filter.targetType));
      }
      if (filter.targetId !== undefined) {
        conditions.push(eq(annotations.targetId, filter.targetId));
      }
      if (filter.kind !== undefined) {
        conditions.push(eq(annotations.kind, filter.kind));
      }
      if (filter.cursor) {
        const cursorCond = or(
          lt(annotations.createdAt, filter.cursor.createdAt),
          and(
            eq(annotations.createdAt, filter.cursor.createdAt),
            lt(annotations.id, filter.cursor.id),
          ),
        );
        if (cursorCond) {
          conditions.push(cursorCond);
        }
      }

      return db
        .select()
        .from(annotations)
        .where(and(...conditions))
        .orderBy(desc(annotations.createdAt), desc(annotations.id))
        .limit(filter.limit);
    },

    async listAllUserAnnotations(db, userId) {
      return db
        .select()
        .from(annotations)
        .where(and(eq(annotations.userId, userId), isNull(annotations.deletedAt)))
        .orderBy(asc(annotations.createdAt), asc(annotations.id));
    },

    async listBacklinks(db, filter) {
      const needle = JSON.stringify([{ targetType: filter.targetType, targetId: filter.targetId }]);
      const conditions = [
        eq(annotations.userId, filter.userId),
        isNull(annotations.deletedAt),
        sql`${annotations.outboundLinks} @> ${needle}::jsonb`,
      ];

      if (filter.cursor) {
        const cursorCond = or(
          lt(annotations.createdAt, filter.cursor.createdAt),
          and(
            eq(annotations.createdAt, filter.cursor.createdAt),
            lt(annotations.id, filter.cursor.id),
          ),
        );
        if (cursorCond) {
          conditions.push(cursorCond);
        }
      }

      return db
        .select()
        .from(annotations)
        .where(and(...conditions))
        .orderBy(desc(annotations.createdAt), desc(annotations.id))
        .limit(filter.limit);
    },

    async updateAnnotation(db, id, patch) {
      const updates: Partial<NewAnnotationRow> = {
        updatedAt: new Date(),
      };
      if (patch.blockId !== undefined) {
        updates.blockId = patch.blockId;
      }
      if (patch.selector !== undefined) {
        updates.selector = patch.selector;
      }
      if (patch.noteMarkdown !== undefined) {
        updates.noteMarkdown = patch.noteMarkdown;
      }
      if (patch.outboundLinks !== undefined) {
        updates.outboundLinks = patch.outboundLinks;
      }

      const rows = await db
        .update(annotations)
        .set(updates)
        .where(and(eq(annotations.id, id), isNull(annotations.deletedAt)))
        .returning();
      return rows[0] ?? null;
    },

    async softDeleteAnnotation(db, id) {
      const now = new Date();
      const rows = await db
        .update(annotations)
        .set({ deletedAt: now, updatedAt: now })
        .where(and(eq(annotations.id, id), isNull(annotations.deletedAt)))
        .returning({ id: annotations.id });
      return rows.length > 0;
    },

    async createChapter(db, input) {
      const rows = await db.insert(userCourseChapters).values(input).returning();
      const row = rows[0];
      if (!row) {
        throw new Error('Failed to insert user_course_chapters row');
      }
      return row;
    },

    async findChapterById(db, id) {
      const rows = await db
        .select()
        .from(userCourseChapters)
        .where(and(eq(userCourseChapters.id, id), isNull(userCourseChapters.deletedAt)))
        .limit(1);
      return rows[0] ?? null;
    },

    async findChapterBySlug(db, userId, courseId, slug) {
      const rows = await db
        .select()
        .from(userCourseChapters)
        .where(
          and(
            eq(userCourseChapters.userId, userId),
            eq(userCourseChapters.courseId, courseId),
            eq(userCourseChapters.slug, slug),
            isNull(userCourseChapters.deletedAt),
          ),
        )
        .limit(1);
      return rows[0] ?? null;
    },

    async listChaptersByCourse(db, userId, courseId) {
      return db
        .select()
        .from(userCourseChapters)
        .where(
          and(
            eq(userCourseChapters.userId, userId),
            eq(userCourseChapters.courseId, courseId),
            isNull(userCourseChapters.deletedAt),
          ),
        )
        .orderBy(asc(userCourseChapters.position), asc(userCourseChapters.createdAt));
    },

    async listAllUserChapters(db, userId) {
      return db
        .select()
        .from(userCourseChapters)
        .where(and(eq(userCourseChapters.userId, userId), isNull(userCourseChapters.deletedAt)))
        .orderBy(asc(userCourseChapters.createdAt), asc(userCourseChapters.id));
    },

    async updateChapter(db, id, patch) {
      const updates: Partial<NewUserCourseChapterRow> = {
        updatedAt: new Date(),
      };
      if (patch.afterUnitId !== undefined) {
        updates.afterUnitId = patch.afterUnitId;
      }
      if (patch.slug !== undefined) {
        updates.slug = patch.slug;
      }
      if (patch.title !== undefined) {
        updates.title = patch.title;
      }
      if (patch.markdownSource !== undefined) {
        updates.markdownSource = patch.markdownSource;
      }
      if (patch.compiledDoc !== undefined) {
        updates.compiledDoc = patch.compiledDoc;
      }
      if (patch.position !== undefined) {
        updates.position = patch.position;
      }

      const rows = await db
        .update(userCourseChapters)
        .set(updates)
        .where(and(eq(userCourseChapters.id, id), isNull(userCourseChapters.deletedAt)))
        .returning();
      return rows[0] ?? null;
    },

    async softDeleteChapter(db, id) {
      const now = new Date();
      const rows = await db
        .update(userCourseChapters)
        .set({ deletedAt: now, updatedAt: now })
        .where(and(eq(userCourseChapters.id, id), isNull(userCourseChapters.deletedAt)))
        .returning({ id: userCourseChapters.id });
      return rows.length > 0;
    },
  };
}
