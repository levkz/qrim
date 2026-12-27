import { and, asc, eq, gt, isNull } from 'drizzle-orm';
import type { Database, Transaction } from '../../db/client';
import {
  type CourseCanDoRow,
  type CourseExerciseRow,
  type CourseLessonRow,
  type CourseRevisionRow,
  type CourseRow,
  type CourseUnitRow,
  type NewCourseCanDoRow,
  type NewCourseExerciseRow,
  type NewCourseLessonRow,
  type NewCourseRevisionRow,
  type NewCourseRow,
  type NewCourseUnitRow,
  type NewTheoryNodeRow,
  type NewUserLessonProgressRow,
  type TheoryNodeRow,
  type UserLessonProgressRow,
  courseCanDos,
  courseExercises,
  courseLessons,
  courseRevisions,
  courseUnits,
  courses,
  theoryNodes,
  userLessonProgress,
} from './schema';

export type Db = Database | Transaction;

export type CourseUpdatePatch = {
  title?: string | undefined;
  description?: string | undefined;
  sourceLanguage?: string | undefined;
  targetLanguage?: string | undefined;
  cefrLevels?: string[] | undefined;
  license?: string | undefined;
  activeRevisionId?: string | null | undefined;
  updatedAt: Date;
};

export interface CoursesRepository {
  findCourseBySlug(db: Db, slug: string): Promise<CourseRow | null>;
  findCourseById(db: Db, id: string): Promise<CourseRow | null>;
  listCourses(
    db: Db,
    options: { targetLanguage?: string | undefined; cursor?: string | undefined; limit: number },
  ): Promise<CourseRow[]>;
  createCourse(db: Db, row: NewCourseRow): Promise<CourseRow>;
  updateCourse(db: Db, courseId: string, patch: CourseUpdatePatch): Promise<CourseRow | null>;
  createRevision(db: Db, row: NewCourseRevisionRow): Promise<CourseRevisionRow>;
  findRevisionById(db: Db, revisionId: string): Promise<CourseRevisionRow | null>;
  insertCanDos(db: Db, rows: NewCourseCanDoRow[]): Promise<CourseCanDoRow[]>;
  listCanDosByRevision(db: Db, revisionId: string): Promise<CourseCanDoRow[]>;
  insertUnits(db: Db, rows: NewCourseUnitRow[]): Promise<CourseUnitRow[]>;
  listUnitsByRevision(db: Db, revisionId: string): Promise<CourseUnitRow[]>;
  insertTheoryNodes(db: Db, rows: NewTheoryNodeRow[]): Promise<TheoryNodeRow[]>;
  listTheoryNodesByRevision(db: Db, revisionId: string): Promise<TheoryNodeRow[]>;
  findTheoryNodeBySlug(db: Db, revisionId: string, slug: string): Promise<TheoryNodeRow | null>;
  insertLessons(db: Db, rows: NewCourseLessonRow[]): Promise<CourseLessonRow[]>;
  listLessonsByRevision(db: Db, revisionId: string): Promise<CourseLessonRow[]>;
  findLessonBySlug(db: Db, revisionId: string, slug: string): Promise<CourseLessonRow | null>;
  insertExercises(db: Db, rows: NewCourseExerciseRow[]): Promise<CourseExerciseRow[]>;
  listExercisesByRevision(db: Db, revisionId: string): Promise<CourseExerciseRow[]>;
  listExercisesByLesson(db: Db, lessonId: string): Promise<CourseExerciseRow[]>;
  listExercisesByTheoryNode(db: Db, theoryNodeId: string): Promise<CourseExerciseRow[]>;
  findLessonProgress(
    db: Db,
    userId: string,
    lessonId: string,
  ): Promise<UserLessonProgressRow | null>;
  listUserProgressForCourse(
    db: Db,
    userId: string,
    courseId: string,
  ): Promise<UserLessonProgressRow[]>;
  upsertLessonProgress(db: Db, row: NewUserLessonProgressRow): Promise<UserLessonProgressRow>;
}

/**
 * Drizzle PostgreSQL repository scoped strictly to `courses` module tables.
 */
export function createCoursesRepository(): CoursesRepository {
  return {
    async findCourseBySlug(db, slug) {
      const [row] = await db
        .select()
        .from(courses)
        .where(and(eq(courses.slug, slug), isNull(courses.deletedAt)))
        .limit(1);
      return row ?? null;
    },

    async findCourseById(db, id) {
      const [row] = await db
        .select()
        .from(courses)
        .where(and(eq(courses.id, id), isNull(courses.deletedAt)))
        .limit(1);
      return row ?? null;
    },

    async listCourses(db, options) {
      const conditions = [isNull(courses.deletedAt)];
      if (options.targetLanguage !== undefined) {
        conditions.push(eq(courses.targetLanguage, options.targetLanguage));
      }
      if (options.cursor !== undefined) {
        conditions.push(gt(courses.id, options.cursor));
      }
      return db
        .select()
        .from(courses)
        .where(and(...conditions))
        .orderBy(asc(courses.id))
        .limit(options.limit + 1);
    },

    async createCourse(db, row) {
      const [created] = await db.insert(courses).values(row).returning();
      if (!created) {
        throw new Error('Failed to insert course row');
      }
      return created;
    },

    async updateCourse(db, courseId, patch) {
      const values: Partial<NewCourseRow> = {
        updatedAt: patch.updatedAt,
      };
      if (patch.title !== undefined) {
        values.title = patch.title;
      }
      if (patch.description !== undefined) {
        values.description = patch.description;
      }
      if (patch.sourceLanguage !== undefined) {
        values.sourceLanguage = patch.sourceLanguage;
      }
      if (patch.targetLanguage !== undefined) {
        values.targetLanguage = patch.targetLanguage;
      }
      if (patch.cefrLevels !== undefined) {
        values.cefrLevels = patch.cefrLevels;
      }
      if (patch.license !== undefined) {
        values.license = patch.license;
      }
      if (patch.activeRevisionId !== undefined) {
        values.activeRevisionId = patch.activeRevisionId;
      }
      const [updated] = await db
        .update(courses)
        .set(values)
        .where(and(eq(courses.id, courseId), isNull(courses.deletedAt)))
        .returning();
      return updated ?? null;
    },

    async createRevision(db, row) {
      const [created] = await db.insert(courseRevisions).values(row).returning();
      if (!created) {
        throw new Error('Failed to insert course revision row');
      }
      return created;
    },

    async findRevisionById(db, revisionId) {
      const [row] = await db
        .select()
        .from(courseRevisions)
        .where(eq(courseRevisions.id, revisionId))
        .limit(1);
      return row ?? null;
    },

    async insertCanDos(db, rows) {
      if (rows.length === 0) {
        return [];
      }
      return db.insert(courseCanDos).values(rows).returning();
    },

    async listCanDosByRevision(db, revisionId) {
      return db
        .select()
        .from(courseCanDos)
        .where(eq(courseCanDos.revisionId, revisionId))
        .orderBy(asc(courseCanDos.position), asc(courseCanDos.canDoKey));
    },

    async insertUnits(db, rows) {
      if (rows.length === 0) {
        return [];
      }
      return db.insert(courseUnits).values(rows).returning();
    },

    async listUnitsByRevision(db, revisionId) {
      return db
        .select()
        .from(courseUnits)
        .where(eq(courseUnits.revisionId, revisionId))
        .orderBy(asc(courseUnits.position), asc(courseUnits.slug));
    },

    async insertTheoryNodes(db, rows) {
      if (rows.length === 0) {
        return [];
      }
      return db.insert(theoryNodes).values(rows).returning();
    },

    async listTheoryNodesByRevision(db, revisionId) {
      return db
        .select()
        .from(theoryNodes)
        .where(eq(theoryNodes.revisionId, revisionId))
        .orderBy(asc(theoryNodes.slug));
    },

    async findTheoryNodeBySlug(db, revisionId, slug) {
      const [row] = await db
        .select()
        .from(theoryNodes)
        .where(and(eq(theoryNodes.revisionId, revisionId), eq(theoryNodes.slug, slug)))
        .limit(1);
      return row ?? null;
    },

    async insertLessons(db, rows) {
      if (rows.length === 0) {
        return [];
      }
      return db.insert(courseLessons).values(rows).returning();
    },

    async listLessonsByRevision(db, revisionId) {
      return db
        .select()
        .from(courseLessons)
        .where(eq(courseLessons.revisionId, revisionId))
        .orderBy(asc(courseLessons.position), asc(courseLessons.slug));
    },

    async findLessonBySlug(db, revisionId, slug) {
      const [row] = await db
        .select()
        .from(courseLessons)
        .where(and(eq(courseLessons.revisionId, revisionId), eq(courseLessons.slug, slug)))
        .limit(1);
      return row ?? null;
    },

    async insertExercises(db, rows) {
      if (rows.length === 0) {
        return [];
      }
      return db.insert(courseExercises).values(rows).returning();
    },

    async listExercisesByRevision(db, revisionId) {
      return db
        .select()
        .from(courseExercises)
        .where(eq(courseExercises.revisionId, revisionId))
        .orderBy(asc(courseExercises.position), asc(courseExercises.exerciseKey));
    },

    async listExercisesByLesson(db, lessonId) {
      return db
        .select()
        .from(courseExercises)
        .where(eq(courseExercises.lessonId, lessonId))
        .orderBy(asc(courseExercises.position), asc(courseExercises.exerciseKey));
    },

    async listExercisesByTheoryNode(db, theoryNodeId) {
      return db
        .select()
        .from(courseExercises)
        .where(eq(courseExercises.theoryNodeId, theoryNodeId))
        .orderBy(asc(courseExercises.position), asc(courseExercises.exerciseKey));
    },

    async findLessonProgress(db, userId, lessonId) {
      const [row] = await db
        .select()
        .from(userLessonProgress)
        .where(
          and(eq(userLessonProgress.userId, userId), eq(userLessonProgress.lessonId, lessonId)),
        )
        .limit(1);
      return row ?? null;
    },

    async listUserProgressForCourse(db, userId, courseId) {
      return db
        .select()
        .from(userLessonProgress)
        .where(
          and(eq(userLessonProgress.userId, userId), eq(userLessonProgress.courseId, courseId)),
        );
    },

    async upsertLessonProgress(db, row) {
      const now = row.updatedAt ?? new Date();
      const [upserted] = await db
        .insert(userLessonProgress)
        .values(row)
        .onConflictDoUpdate({
          target: [userLessonProgress.userId, userLessonProgress.lessonId],
          set: {
            attemptedExerciseIds: row.attemptedExerciseIds ?? [],
            walkthroughCompletedAt: row.walkthroughCompletedAt ?? null,
            updatedAt: now,
          },
        })
        .returning();
      if (!upserted) {
        throw new Error('Failed to upsert lesson progress row');
      }
      return upserted;
    },
  };
}
