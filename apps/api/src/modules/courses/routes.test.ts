import { describe, expect, test } from 'bun:test';
import { ProblemDetailsSchema, createId } from '@qrim/shared';
import { createApp } from '../../app';
import type { Database } from '../../db/client';
import { createLogger } from '../../lib/logger';
import type { QrimAuth } from '../identity';
import { createFsrs6Scheduler } from '../srs/scheduler';
import { createSrsService } from '../srs/service';
import { makeFakeDb, makeFakeSrsRepo } from '../srs/test-helpers';
import { DEFAULT_CAPABILITIES } from '../system';
import {
  CompiledCourseRevisionResponseSchema,
  CourseCompetenceResponseSchema,
  CourseLessonDetailSchema,
  CourseListPageSchema,
  CourseTreeResponseSchema,
  LessonProgressResponseSchema,
  TheoryNodeDetailSchema,
} from './schema';
import { createCoursesService } from './service';
import { makeFakeCoursesRepo, makeSampleBundle } from './test-helpers';

function makeTestApp() {
  const { repo } = makeFakeCoursesRepo();
  const srsFake = makeFakeSrsRepo();
  const srsService = createSrsService({
    db: makeFakeDb(),
    repo: srsFake.repo,
    scheduler: createFsrs6Scheduler({ enableFuzz: false }),
    now: () => new Date('2026-12-27T09:00:00.000Z'),
  });
  const coursesService = createCoursesService({
    db: makeFakeDb() as Database,
    repo,
    srsService,
    writeOutbox: async () => createId(),
    now: () => new Date('2026-12-27T09:00:00.000Z'),
  });

  const mockAuth = {
    api: {
      async getSession({ headers }: { headers: Headers }) {
        const token = headers.get('x-test-user');
        if (!token) {
          return null;
        }
        return {
          user: {
            id: token,
            email: `${token}@qrim.test`,
            name: token,
          },
          session: {
            id: `sess-${token}`,
            expiresAt: new Date('2026-12-31T00:00:00.000Z'),
          },
        };
      },
    },
    async handler() {
      return new Response('ok');
    },
  } as unknown as QrimAuth;

  const app = createApp({
    corsOrigin: 'http://localhost:3000',
    logger: createLogger('test'),
    capabilities: DEFAULT_CAPABILITIES,
    auth: mockAuth,
    srsService,
    coursesService,
  });

  return { app, srsFake };
}

describe('Courses HTTP routes', () => {
  test('protects write and competence endpoints with 401 RFC 9457 Problem Details', async () => {
    const { app } = makeTestApp();

    const bundleRes = await app.request('/v1/courses/bundles', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ manifestYaml: 'slug: x', files: {} }),
    });
    expect(bundleRes.status).toBe(401);
    expect(bundleRes.headers.get('content-type')).toContain('application/problem+json');
    expect(ProblemDetailsSchema.parse(await bundleRes.json()).code).toBe('UNAUTHORIZED');

    const progressRes = await app.request('/v1/courses/french-a1/lessons/l1/progress', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    expect(progressRes.status).toBe(401);

    const compRes = await app.request('/v1/courses/french-a1/competence');
    expect(compRes.status).toBe(401);
  });

  test('returns 422 with diagnostics for broken :theory refs in POST /v1/courses/bundles', async () => {
    const { app } = makeTestApp();
    const manifestYaml = `slug: bad-refs
version: 1.0.0
title: Bad Refs
sourceLanguage: en
targetLanguage: fr
cefrLevels: [A1]
license: CC0-1.0
lexiconRevision: rev-1
units:
  - slug: unit-1
    title: Unit 1
    lessons:
      - units/01/lesson.md
`;
    const res = await app.request('/v1/courses/bundles', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-test-user': 'author-1',
      },
      body: JSON.stringify({
        manifestYaml,
        files: {
          'units/01/lesson.md': '# Hello\n\nSee :theory[ghost]{ref="theory/missing"}.\n',
        },
      }),
    });

    expect(res.status).toBe(422);
    expect(res.headers.get('content-type')).toContain('application/problem+json');
    const problem = ProblemDetailsSchema.parse(await res.json());
    expect(problem.code).toBe('VALIDATION_ERROR');
    expect(Array.isArray(problem.details?.diagnostics)).toBe(true);
  });

  test('compiles bundle, supports ETag/304 caching, bidirectional graph reads, progress, and competence', async () => {
    const { app, srsFake } = makeTestApp();
    const bundle = makeSampleBundle();

    // Compile bundle
    const createRes = await app.request('/v1/courses/bundles', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-test-user': 'author-1',
      },
      body: JSON.stringify({
        manifestYaml: bundle.manifestYaml,
        files: bundle.files,
      }),
    });
    expect(createRes.status).toBe(201);
    const compiled = CompiledCourseRevisionResponseSchema.parse(await createRes.json());
    expect(compiled.counts.exercises).toBe(5);

    // Public list + ETag / 304
    const listRes = await app.request('/v1/courses');
    expect(listRes.status).toBe(200);
    const listEtag = listRes.headers.get('etag');
    expect(listEtag).toBeTruthy();
    expect(listRes.headers.get('cache-control')).toBe('public, max-age=60');
    const listPage = CourseListPageSchema.parse(await listRes.json());
    expect(listPage.items).toHaveLength(1);

    const list304 = await app.request('/v1/courses', {
      headers: { 'If-None-Match': listEtag ?? '' },
    });
    expect(list304.status).toBe(304);

    // Course tree by slug + weak ETag 304
    const treeRes = await app.request('/v1/courses/french-a1');
    expect(treeRes.status).toBe(200);
    const treeEtag = treeRes.headers.get('etag');
    expect(treeEtag).toBeTruthy();
    const tree = CourseTreeResponseSchema.parse(await treeRes.json());
    expect(tree.course.id).toBe(compiled.course.id);

    const tree304 = await app.request('/v1/courses/french-a1', {
      headers: { 'If-None-Match': `W/${treeEtag}` },
    });
    expect(tree304.status).toBe(304);

    // Lesson detail + ETag 304
    const lessonRes = await app.request('/v1/courses/french-a1/lessons/01-habits-lesson');
    expect(lessonRes.status).toBe(200);
    const lessonEtag = lessonRes.headers.get('etag');
    const lesson = CourseLessonDetailSchema.parse(await lessonRes.json());
    expect(lesson.exercises[0]?.theory?.slug).toBe('present-tense');

    const lesson304 = await app.request('/v1/courses/french-a1/lessons/01-habits-lesson', {
      headers: { 'If-None-Match': `"other", ${lessonEtag}` },
    });
    expect(lesson304.status).toBe(304);

    // Theory detail + back-referenced exercises + ETag 304
    const theoryRes = await app.request('/v1/courses/french-a1/theory/present-tense');
    expect(theoryRes.status).toBe(200);
    const theoryEtag = theoryRes.headers.get('etag');
    const theory = TheoryNodeDetailSchema.parse(await theoryRes.json());
    expect(theory.exercises.map((ex) => ex.exerciseKey)).toEqual(['ex-1', 'ex-2', 'ex-3', 'ex-4']);

    const theory304 = await app.request('/v1/courses/french-a1/theory/present-tense', {
      headers: { 'If-None-Match': theoryEtag ?? '' },
    });
    expect(theory304.status).toBe(304);

    // Progress -> covered
    const progressRes = await app.request(
      '/v1/courses/french-a1/lessons/01-habits-lesson/progress',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-test-user': 'learner-1',
        },
        body: JSON.stringify({
          attemptedExerciseIds: ['ex-1', 'ex-2', 'ex-3', 'ex-4', 'ex-5'],
          walkthroughCompleted: true,
          enrollSrs: true,
        }),
      },
    );
    expect(progressRes.status).toBe(200);
    const progress = LessonProgressResponseSchema.parse(await progressRes.json());
    expect(progress.status).toBe('covered');
    expect(progress.enrolledCardCount).toBe(5);

    // Promote 4/5 cards to review with stability >= 3 => demonstrated
    let promoted = 0;
    for (const card of progress.enrolledCards) {
      if (promoted >= 4) break;
      const row = srsFake.cardStore.get(card.id);
      if (row) {
        srsFake.cardStore.set(card.id, { ...row, state: 'review', stability: 5.0 });
        promoted++;
      }
    }

    const compRes = await app.request('/v1/courses/french-a1/competence', {
      headers: { 'x-test-user': 'learner-1' },
    });
    expect(compRes.status).toBe(200);
    const comp = CourseCompetenceResponseSchema.parse(await compRes.json());
    expect(comp.lessons.find((l) => l.lessonSlug === '01-habits-lesson')?.status).toBe(
      'demonstrated',
    );
    expect(comp.canDos.find((c) => c.canDoKey === 'a1-habits')?.status).toBe('in_progress');

    // Complete reading lesson walkthrough too => can-do transitions to demonstrated
    const readingRes = await app.request(
      '/v1/courses/french-a1/lessons/01-habits-reading/progress',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-test-user': 'learner-1',
        },
        body: JSON.stringify({
          attemptedExerciseIds: [],
          walkthroughCompleted: true,
          enrollSrs: false,
        }),
      },
    );
    expect(readingRes.status).toBe(200);

    const compAfterRes = await app.request('/v1/courses/french-a1/competence', {
      headers: { 'x-test-user': 'learner-1' },
    });
    const compAfter = CourseCompetenceResponseSchema.parse(await compAfterRes.json());
    expect(compAfter.canDos.find((c) => c.canDoKey === 'a1-habits')?.status).toBe('demonstrated');
  });
});
