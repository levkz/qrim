import { createId } from '@qrim/shared';
import type { CoursesRepository } from './repository';
import type {
  CourseCanDoRow,
  CourseExerciseRow,
  CourseLessonRow,
  CourseRevisionRow,
  CourseRow,
  CourseUnitRow,
  TheoryNodeRow,
  UserLessonProgressRow,
} from './schema';

/**
 * In-memory fake `CoursesRepository` mirroring PostgreSQL `courses` module tables.
 */
export function makeFakeCoursesRepo(): {
  repo: CoursesRepository;
  stores: {
    courses: Map<string, CourseRow>;
    revisions: Map<string, CourseRevisionRow>;
    canDos: Map<string, CourseCanDoRow>;
    units: Map<string, CourseUnitRow>;
    theories: Map<string, TheoryNodeRow>;
    lessons: Map<string, CourseLessonRow>;
    exercises: Map<string, CourseExerciseRow>;
    progress: Map<string, UserLessonProgressRow>;
  };
} {
  const courses = new Map<string, CourseRow>();
  const revisions = new Map<string, CourseRevisionRow>();
  const canDos = new Map<string, CourseCanDoRow>();
  const units = new Map<string, CourseUnitRow>();
  const theories = new Map<string, TheoryNodeRow>();
  const lessons = new Map<string, CourseLessonRow>();
  const exercises = new Map<string, CourseExerciseRow>();
  const progress = new Map<string, UserLessonProgressRow>();

  const repo: CoursesRepository = {
    async findCourseBySlug(_db, slug) {
      for (const row of courses.values()) {
        if (!row.deletedAt && row.slug === slug) {
          return row;
        }
      }
      return null;
    },
    async findCourseById(_db, id) {
      const row = courses.get(id);
      return row && !row.deletedAt ? row : null;
    },
    async listCourses(_db, options) {
      return Array.from(courses.values())
        .filter((row) => {
          if (row.deletedAt) return false;
          if (
            options.targetLanguage !== undefined &&
            row.targetLanguage !== options.targetLanguage
          ) {
            return false;
          }
          if (options.cursor !== undefined && row.id <= options.cursor) {
            return false;
          }
          return true;
        })
        .sort((a, b) => a.id.localeCompare(b.id))
        .slice(0, options.limit + 1);
    },
    async createCourse(_db, row) {
      const now = row.createdAt ?? new Date();
      const created: CourseRow = {
        id: row.id,
        slug: row.slug,
        title: row.title,
        description: row.description ?? '',
        sourceLanguage: row.sourceLanguage,
        targetLanguage: row.targetLanguage,
        cefrLevels: row.cefrLevels ?? [],
        license: row.license,
        activeRevisionId: row.activeRevisionId ?? null,
        authorUserId: row.authorUserId ?? null,
        createdAt: now,
        updatedAt: row.updatedAt ?? now,
        deletedAt: null,
      };
      courses.set(created.id, created);
      return created;
    },
    async updateCourse(_db, courseId, patch) {
      const existing = courses.get(courseId);
      if (!existing || existing.deletedAt) {
        return null;
      }
      const updated: CourseRow = {
        ...existing,
        ...(patch.title !== undefined ? { title: patch.title } : {}),
        ...(patch.description !== undefined ? { description: patch.description } : {}),
        ...(patch.sourceLanguage !== undefined ? { sourceLanguage: patch.sourceLanguage } : {}),
        ...(patch.targetLanguage !== undefined ? { targetLanguage: patch.targetLanguage } : {}),
        ...(patch.cefrLevels !== undefined ? { cefrLevels: patch.cefrLevels } : {}),
        ...(patch.license !== undefined ? { license: patch.license } : {}),
        ...(patch.activeRevisionId !== undefined
          ? { activeRevisionId: patch.activeRevisionId }
          : {}),
        updatedAt: patch.updatedAt,
      };
      courses.set(courseId, updated);
      return updated;
    },
    async createRevision(_db, row) {
      const created: CourseRevisionRow = {
        id: row.id,
        courseId: row.courseId,
        version: row.version,
        contentHash: row.contentHash,
        manifest: row.manifest,
        lexiconRevision: row.lexiconRevision,
        createdByUserId: row.createdByUserId ?? null,
        createdAt: row.createdAt ?? new Date(),
      };
      revisions.set(created.id, created);
      return created;
    },
    async findRevisionById(_db, revisionId) {
      return revisions.get(revisionId) ?? null;
    },
    async insertCanDos(_db, rows) {
      const inserted: CourseCanDoRow[] = [];
      for (const row of rows) {
        const created: CourseCanDoRow = {
          id: row.id,
          revisionId: row.revisionId,
          canDoKey: row.canDoKey,
          cefr: row.cefr,
          statement: row.statement,
          position: row.position ?? 0,
        };
        canDos.set(created.id, created);
        inserted.push(created);
      }
      return inserted;
    },
    async listCanDosByRevision(_db, revisionId) {
      return Array.from(canDos.values())
        .filter((r) => r.revisionId === revisionId)
        .sort((a, b) => a.position - b.position || a.canDoKey.localeCompare(b.canDoKey));
    },
    async insertUnits(_db, rows) {
      const inserted: CourseUnitRow[] = [];
      for (const row of rows) {
        const created: CourseUnitRow = {
          id: row.id,
          revisionId: row.revisionId,
          slug: row.slug,
          title: row.title,
          description: row.description ?? '',
          canDoIds: row.canDoIds ?? [],
          position: row.position ?? 0,
        };
        units.set(created.id, created);
        inserted.push(created);
      }
      return inserted;
    },
    async listUnitsByRevision(_db, revisionId) {
      return Array.from(units.values())
        .filter((r) => r.revisionId === revisionId)
        .sort((a, b) => a.position - b.position || a.slug.localeCompare(b.slug));
    },
    async insertTheoryNodes(_db, rows) {
      const inserted: TheoryNodeRow[] = [];
      for (const row of rows) {
        const created: TheoryNodeRow = {
          id: row.id,
          revisionId: row.revisionId,
          slug: row.slug,
          filePath: row.filePath,
          title: row.title,
          markdownSource: row.markdownSource,
          compiledDoc: row.compiledDoc,
          blockIds: row.blockIds ?? [],
          createdAt: row.createdAt ?? new Date(),
        };
        theories.set(created.id, created);
        inserted.push(created);
      }
      return inserted;
    },
    async listTheoryNodesByRevision(_db, revisionId) {
      return Array.from(theories.values())
        .filter((r) => r.revisionId === revisionId)
        .sort((a, b) => a.slug.localeCompare(b.slug));
    },
    async findTheoryNodeBySlug(_db, revisionId, slug) {
      for (const row of theories.values()) {
        if (row.revisionId === revisionId && row.slug === slug) {
          return row;
        }
      }
      return null;
    },
    async insertLessons(_db, rows) {
      const inserted: CourseLessonRow[] = [];
      for (const row of rows) {
        const created: CourseLessonRow = {
          id: row.id,
          revisionId: row.revisionId,
          unitId: row.unitId,
          slug: row.slug,
          filePath: row.filePath,
          title: row.title,
          position: row.position ?? 0,
          markdownSource: row.markdownSource,
          compiledDoc: row.compiledDoc,
          blockIds: row.blockIds ?? [],
          theoryRefs: row.theoryRefs ?? [],
          createdAt: row.createdAt ?? new Date(),
        };
        lessons.set(created.id, created);
        inserted.push(created);
      }
      return inserted;
    },
    async listLessonsByRevision(_db, revisionId) {
      return Array.from(lessons.values())
        .filter((r) => r.revisionId === revisionId)
        .sort((a, b) => a.position - b.position || a.slug.localeCompare(b.slug));
    },
    async findLessonBySlug(_db, revisionId, slug) {
      for (const row of lessons.values()) {
        if (row.revisionId === revisionId && row.slug === slug) {
          return row;
        }
      }
      return null;
    },
    async insertExercises(_db, rows) {
      const inserted: CourseExerciseRow[] = [];
      for (const row of rows) {
        const created: CourseExerciseRow = {
          id: row.id,
          revisionId: row.revisionId,
          lessonId: row.lessonId,
          exerciseKey: row.exerciseKey,
          theoryNodeId: row.theoryNodeId ?? null,
          canDoId: row.canDoId ?? null,
          senseRef: row.senseRef ?? null,
          spec: row.spec,
          position: row.position ?? 0,
        };
        exercises.set(created.id, created);
        inserted.push(created);
      }
      return inserted;
    },
    async listExercisesByRevision(_db, revisionId) {
      return Array.from(exercises.values())
        .filter((r) => r.revisionId === revisionId)
        .sort((a, b) => a.position - b.position || a.exerciseKey.localeCompare(b.exerciseKey));
    },
    async listExercisesByLesson(_db, lessonId) {
      return Array.from(exercises.values())
        .filter((r) => r.lessonId === lessonId)
        .sort((a, b) => a.position - b.position || a.exerciseKey.localeCompare(b.exerciseKey));
    },
    async listExercisesByTheoryNode(_db, theoryNodeId) {
      return Array.from(exercises.values())
        .filter((r) => r.theoryNodeId === theoryNodeId)
        .sort((a, b) => a.position - b.position || a.exerciseKey.localeCompare(b.exerciseKey));
    },
    async findLessonProgress(_db, userId, lessonId) {
      return progress.get(`${userId}:${lessonId}`) ?? null;
    },
    async listUserProgressForCourse(_db, userId, courseId) {
      return Array.from(progress.values()).filter(
        (r) => r.userId === userId && r.courseId === courseId,
      );
    },
    async upsertLessonProgress(_db, row) {
      const key = `${row.userId}:${row.lessonId}`;
      const existing = progress.get(key);
      const saved: UserLessonProgressRow = {
        id: existing?.id ?? row.id,
        userId: row.userId,
        courseId: row.courseId,
        lessonId: row.lessonId,
        attemptedExerciseIds: row.attemptedExerciseIds ?? [],
        walkthroughCompletedAt: row.walkthroughCompletedAt ?? null,
        createdAt: existing?.createdAt ?? row.createdAt ?? new Date(),
        updatedAt: row.updatedAt ?? new Date(),
      };
      progress.set(key, saved);
      return saved;
    },
  };

  return {
    repo,
    stores: { courses, revisions, canDos, units, theories, lessons, exercises, progress },
  };
}

/**
 * Generates a realistic French A1 sample bundle with 1 theory node, 2 lessons, 2 can-dos, and 5 exercises.
 */
export function makeSampleBundle(overrides?: {
  version?: string;
  senseId?: string;
  manifestYaml?: string;
  files?: Record<string, string>;
}): { manifestYaml: string; files: Record<string, string>; senseId: string } {
  const version = overrides?.version ?? '1.0.0';
  const senseId = overrides?.senseId ?? createId();
  const manifestYaml =
    overrides?.manifestYaml ??
    `slug: french-a1
version: ${version}
title: Everyday French A1
description: Starter French course
sourceLanguage: en
targetLanguage: fr
cefrLevels:
  - A1
license: CC-BY-SA-4.0
lexiconRevision: lex-rev-2026-12
canDos:
  - id: a1-habits
    cefr: A1
    statement: Describe daily eating habits using regular -er verbs
  - id: a1-reading
    cefr: A1
    statement: Recognize basic pronunciation notes
units:
  - slug: unit-01-habits
    title: Daily Habits
    description: Verbs and routines
    lessons:
      - units/01-habits/lesson.md
      - units/01-habits/reading.md
    theoryRefs:
      - theory/present-tense
    canDoIds:
      - a1-habits
      - a1-reading
`;

  const files = overrides?.files ?? {
    'theory/present-tense.md': `# Present Tense {#theory-present}

Regular **-er** verbs follow predictable endings in the present tense {#theory-rule-er}.
`,
    'units/01-habits/lesson.md': `# Talking About Habits {#u1-habits}

Review the :theory[present tense]{ref="theory/present-tense"} before practicing.

:::exercise{id="ex-1" type="cloze" theory="theory/present-tense" canDoId="a1-habits" senseRef="${senseId}" skill="cloze"}
prompt: "Fill in the verb"
sentence: "Nous {{mangeons}} du pain."
:::

:::exercise{id="ex-2" type="typed" theory="theory/present-tense" canDoId="a1-habits" skill="productive_typed"}
prompt: "Type I eat"
expectedAnswer: "je mange"
:::

:::exercise{id="ex-3" type="multiple_choice" theory="theory/present-tense" canDoId="a1-habits"}
prompt: "Choose the correct ending for nous"
options:
  - "-e"
  - "-ons"
correctIndex: 1
:::

:::exercise{id="ex-4" type="word_bank" theory="theory/present-tense" canDoId="a1-habits"}
prompt: "Build the phrase"
tokens:
  - "nous"
  - "mangeons"
  - "pain"
answer:
  - "nous"
  - "mangeons"
:::

:::exercise{id="ex-5" type="typed" canDoId="a1-habits"}
prompt: "Type you eat (formal)"
expectedAnswer: "vous mangez"
:::
`,
    'units/01-habits/reading.md': `# Cultural Reading {#u1-reading}

Meals are often shared slowly with family {#reading-note}.
`,
  };

  return { manifestYaml, files, senseId };
}
