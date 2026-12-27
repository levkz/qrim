import { describe, expect, test } from 'bun:test';
import { createId } from '@qrim/shared';
import type { Database } from '../../db/client';
import type { OutboxEventInput } from '../../db/outbox';
import { ForbiddenError, NotFoundError, ValidationError } from '../../lib/errors';
import { createFsrs6Scheduler } from '../srs/scheduler';
import { createSrsService } from '../srs/service';
import { makeFakeDb, makeFakeSrsRepo } from '../srs/test-helpers';
import { createCoursesService } from './service';
import { makeFakeCoursesRepo, makeSampleBundle } from './test-helpers';

function makeHarness() {
  const { repo, stores } = makeFakeCoursesRepo();
  const srsFake = makeFakeSrsRepo();
  const outboxEvents: OutboxEventInput[] = [];
  let clock = new Date('2026-12-27T09:00:00.000Z');

  const srsService = createSrsService({
    db: makeFakeDb(),
    repo: srsFake.repo,
    scheduler: createFsrs6Scheduler({ enableFuzz: false }),
    now: () => clock,
  });

  const coursesService = createCoursesService({
    db: makeFakeDb() as Database,
    repo,
    srsService,
    writeOutbox: async (_tx, event) => {
      outboxEvents.push(event);
      return createId();
    },
    now: () => clock,
  });

  return {
    coursesService,
    srsService,
    srsFake,
    stores,
    outboxEvents,
    setNow: (next: Date) => {
      clock = next;
    },
  };
}

describe('coursesService', () => {
  test('compiles a valid bundle into immutable revision, graph rows, and course.compiled outbox event', async () => {
    const h = makeHarness();
    const bundle = makeSampleBundle();

    const compiled = await h.coursesService.compileBundle(
      { manifestYaml: bundle.manifestYaml, files: bundle.files },
      'author-1',
    );

    expect(compiled.course.slug).toBe('french-a1');
    expect(compiled.course.activeRevisionId).toBe(compiled.revision.id);
    expect(compiled.revision.lexiconRevision).toBe('lex-rev-2026-12');
    expect(compiled.counts).toEqual({
      canDos: 2,
      units: 1,
      lessons: 2,
      theoryNodes: 1,
      exercises: 5,
    });
    expect(h.outboxEvents).toHaveLength(1);
    expect(h.outboxEvents[0]?.eventType).toBe('course.compiled');
    expect(h.outboxEvents[0]?.aggregateId).toBe(compiled.revision.id);

    // Compiling v1.1.0 creates a second immutable revision and preserves v1.0.0.
    const v2Bundle = makeSampleBundle({ version: '1.1.0', senseId: bundle.senseId });
    const compiledV2 = await h.coursesService.compileBundle(
      { manifestYaml: v2Bundle.manifestYaml, files: v2Bundle.files },
      'author-1',
    );

    expect(compiledV2.revision.id).not.toBe(compiled.revision.id);
    expect(compiledV2.revision.version).toBe('1.1.0');
    expect(h.stores.revisions.size).toBe(2);
    expect(h.stores.courses.get(compiled.course.id)?.activeRevisionId).toBe(compiledV2.revision.id);

    // Different author cannot overwrite an authored course.
    await expect(
      h.coursesService.compileBundle(
        { manifestYaml: v2Bundle.manifestYaml, files: v2Bundle.files },
        'other-user',
      ),
    ).rejects.toBeInstanceOf(ForbiddenError);
  });

  test('rejects broken :theory refs, missing lessons, path traversal, and invalid exercise refs with 422 diagnostics', async () => {
    const h = makeHarness();
    const manifestYaml = `slug: broken-course
version: 1.0.0
title: Broken Course
sourceLanguage: en
targetLanguage: fr
cefrLevels: [A1]
license: CC0-1.0
lexiconRevision: rev-1
canDos:
  - id: a1-intro
    cefr: A1
    statement: Intro
units:
  - slug: unit-01
    title: Unit 1
    lessons:
      - units/01/lesson.md
      - units/01/missing.md
    theoryRefs:
      - theory/missing-unit-theory
    canDoIds:
      - a1-intro
`;
    const files = {
      '../escape.md': '# Bad',
      'units/01/lesson.md': `# Lesson {#lesson-1}

Broken inline :theory[ghost rule]{ref="theory/does-not-exist"}.

:::exercise{id="ex-bad" type="typed" theory="theory/no-such-node" canDoId="missing-cando"}
prompt: "Type hi"
expectedAnswer: "salut"
:::
`,
    };

    try {
      await h.coursesService.compileBundle({ manifestYaml, files }, 'author-1');
      throw new Error('Expected ValidationError');
    } catch (err) {
      expect(err).toBeInstanceOf(ValidationError);
      const diagnostics = (err as ValidationError).details?.diagnostics as Array<{ code: string }>;
      const codes = diagnostics.map((d) => d.code);
      expect(codes).toContain('invalid_file_path');
      expect(codes).toContain('missing_lesson_file');
      expect(codes).toContain('broken_theory_ref');
      expect(codes).toContain('broken_exercise_theory_ref');
      expect(codes).toContain('broken_exercise_cando_ref');
    }

    expect(h.stores.courses.size).toBe(0);
    expect(h.outboxEvents).toHaveLength(0);
  });

  test('exposes bidirectional theory <-> exercise links on lesson and theory reads', async () => {
    const h = makeHarness();
    const bundle = makeSampleBundle();
    await h.coursesService.compileBundle(
      { manifestYaml: bundle.manifestYaml, files: bundle.files },
      'author-1',
    );

    const tree = await h.coursesService.getCourseTree('french-a1');
    expect(tree.units[0]?.lessons.map((l) => l.slug)).toEqual([
      '01-habits-lesson',
      '01-habits-reading',
    ]);
    expect(tree.theoryNodes[0]).toMatchObject({
      slug: 'present-tense',
      exerciseCount: 4,
    });

    const lesson = await h.coursesService.getLessonDetail('french-a1', '01-habits-lesson');
    expect(lesson.linkedTheoryNodes.map((t) => t.slug)).toEqual(['present-tense']);
    expect(lesson.exercises).toHaveLength(5);
    expect(lesson.exercises[0]?.theory?.slug).toBe('present-tense');
    expect(lesson.exercises[4]?.theory).toBeNull();

    const theory = await h.coursesService.getTheoryDetail('french-a1', 'present-tense');
    expect(theory.exercises.map((e) => e.exerciseKey)).toEqual(['ex-1', 'ex-2', 'ex-3', 'ex-4']);
    expect(theory.exercises[0]?.lessonSlug).toBe('01-habits-lesson');
    expect(theory.referencedByLessons.map((l) => l.slug)).toEqual(['01-habits-lesson']);

    await expect(h.coursesService.getLessonDetail('french-a1', 'missing')).rejects.toBeInstanceOf(
      NotFoundError,
    );
  });

  test('transitions lesson and CEFR can-do competence not_started -> in_progress -> covered -> demonstrated', async () => {
    const h = makeHarness();
    const bundle = makeSampleBundle();
    await h.coursesService.compileBundle(
      { manifestYaml: bundle.manifestYaml, files: bundle.files },
      'author-1',
    );

    // 1. Initial state: not_started.
    let comp = await h.coursesService.getCourseCompetence('learner-1', 'french-a1');
    expect(comp.lessons.find((l) => l.lessonSlug === '01-habits-lesson')?.status).toBe(
      'not_started',
    );
    expect(comp.canDos.find((c) => c.canDoKey === 'a1-habits')?.status).toBe('not_started');

    // 2. Partial attempts + walkthrough completed => in_progress.
    const partial = await h.coursesService.recordLessonProgress(
      'learner-1',
      'french-a1',
      '01-habits-lesson',
      {
        attemptedExerciseIds: ['ex-1', 'ex-2'],
        walkthroughCompleted: true,
        enrollSrs: true,
      },
    );
    expect(partial.status).toBe('in_progress');
    expect(partial.enrolledCardCount).toBe(5);

    // Unknown exercise IDs rejected.
    await expect(
      h.coursesService.recordLessonProgress('learner-1', 'french-a1', '01-habits-lesson', {
        attemptedExerciseIds: ['ex-does-not-exist'],
        enrollSrs: false,
      }),
    ).rejects.toBeInstanceOf(ValidationError);

    // 3. Complete remaining attempts (5/5) + reading lesson walkthrough => covered.
    const covered = await h.coursesService.recordLessonProgress(
      'learner-1',
      'french-a1',
      '01-habits-lesson',
      {
        attemptedExerciseIds: ['ex-3', 'ex-4', 'ex-5'],
        enrollSrs: false,
      },
    );
    expect(covered.status).toBe('covered');

    // 0-exercise reading lesson becomes covered after walkthrough, never vacuously demonstrated.
    const readingDone = await h.coursesService.recordLessonProgress(
      'learner-1',
      'french-a1',
      '01-habits-reading',
      {
        attemptedExerciseIds: [],
        walkthroughCompleted: true,
        enrollSrs: false,
      },
    );
    expect(readingDone.status).toBe('covered');

    comp = await h.coursesService.getCourseCompetence('learner-1', 'french-a1');
    expect(comp.canDos.find((c) => c.canDoKey === 'a1-habits')?.status).toBe('covered');
    expect(comp.canDos.find((c) => c.canDoKey === 'a1-reading')?.status).toBe('covered');

    // 4. Mark 3/5 (60% < 80%) SRS items demonstrated => remains covered.
    const cards = await h.srsService.getAllUserCards('learner-1');
    expect(cards).toHaveLength(5);

    const [c1, c2, c3, c4] = cards;
    if (!c1 || !c2 || !c3 || !c4) {
      throw new Error('Expected 5 enrolled SRS cards');
    }

    // Card 1 & 2 reach state=review with stability >= 3 days.
    for (const card of [c1, c2]) {
      const row = h.srsFake.cardStore.get(card.id);
      if (row) {
        h.srsFake.cardStore.set(card.id, { ...row, state: 'review', stability: 4.2 });
      }
    }
    // Card 3 has a scheduled review log with rating >= 3 and scheduledIntervalDays >= 1.
    h.srsFake.reviewStore.set(createId(), {
      reviewId: createId(),
      userId: 'learner-1',
      cardId: c3.id,
      targetItemType: c3.targetItemType,
      targetItemId: c3.targetItemId,
      targetRevision: c3.targetRevision,
      reviewTime: new Date('2026-12-27T09:10:00.000Z'),
      dayCutoffOffsetMins: 240,
      timezone: 'UTC',
      rating: 3,
      stateBefore: 'learning',
      stateAfter: 'review',
      reviewType: 'scheduled',
      elapsedSeconds: 600,
      scheduledIntervalDays: 1,
      dBefore: 5,
      sBefore: 1,
      dAfter: 4.8,
      sAfter: 2.1,
      schedulerId: 'fsrs-6',
      paramsHash: 'test-hash',
      skillTemplate: c3.skillTemplate,
      direction: c3.direction,
      durationMs: 1200,
      answerGiven: null,
      correct: true,
      hintUsed: false,
      clientId: null,
      createdAt: new Date('2026-12-27T09:10:00.000Z'),
    });

    comp = await h.coursesService.getCourseCompetence('learner-1', 'french-a1');
    expect(comp.lessons.find((l) => l.lessonSlug === '01-habits-lesson')?.status).toBe('covered');
    expect(
      comp.lessons.find((l) => l.lessonSlug === '01-habits-lesson')?.demonstratedSrsCount,
    ).toBe(3);

    // 5. Mark 4/5 (80% >= 80%) SRS items demonstrated => transitions to demonstrated.
    const c4Row = h.srsFake.cardStore.get(c4.id);
    if (c4Row) {
      h.srsFake.cardStore.set(c4.id, { ...c4Row, state: 'review', stability: 3.0 });
    }

    comp = await h.coursesService.getCourseCompetence('learner-1', 'french-a1');
    expect(comp.lessons.find((l) => l.lessonSlug === '01-habits-lesson')?.status).toBe(
      'demonstrated',
    );
    expect(comp.canDos.find((c) => c.canDoKey === 'a1-habits')?.status).toBe('demonstrated');
    expect(comp.summary.lessonCounts).toEqual({
      not_started: 0,
      in_progress: 0,
      covered: 1,
      demonstrated: 1,
    });
  });

  test('never marks a lesson demonstrated when walkthrough is incomplete even with strong SRS state', async () => {
    const h = makeHarness();
    const bundle = makeSampleBundle();
    await h.coursesService.compileBundle(
      { manifestYaml: bundle.manifestYaml, files: bundle.files },
      'author-1',
    );

    await h.coursesService.recordLessonProgress('learner-2', 'french-a1', '01-habits-lesson', {
      attemptedExerciseIds: ['ex-1', 'ex-2', 'ex-3', 'ex-4', 'ex-5'],
      walkthroughCompleted: false,
      enrollSrs: true,
    });

    const cards = await h.srsService.getAllUserCards('learner-2');
    for (const card of cards) {
      const row = h.srsFake.cardStore.get(card.id);
      if (row) {
        h.srsFake.cardStore.set(card.id, { ...row, state: 'review', stability: 10 });
      }
    }

    const comp = await h.coursesService.getCourseCompetence('learner-2', 'french-a1');
    expect(comp.lessons.find((l) => l.lessonSlug === '01-habits-lesson')?.status).toBe(
      'in_progress',
    );
  });
});
