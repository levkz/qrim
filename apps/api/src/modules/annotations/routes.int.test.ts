import { afterAll, describe, expect, test } from 'bun:test';
import {
  AccountExportBundleSchema,
  AnnotationPageSchema,
  AnnotationSchema,
  ProblemDetailsSchema,
  UserCourseChapterListSchema,
  UserCourseChapterSchema,
} from '@qrim/shared';
import { eq } from 'drizzle-orm';
import { createApp } from '../../app';
import { loadConfig } from '../../config';
import { createDb } from '../../db/client';
import { outboxEvents } from '../../db/outbox';
import { createLogger } from '../../lib/logger';
import { createAuth, users } from '../identity';
import { DEFAULT_CAPABILITIES } from '../system';
import { createUsersRepository, createUsersService, userProfiles } from '../users';
import { createAnnotationsRepository } from './repository';
import { annotations, userCourseChapters } from './schema';
import { createAnnotationsService } from './service';

const config = loadConfig();
const { db, pool } = createDb(config.DATABASE_URL);
const auth = createAuth({
  db,
  secret: config.BETTER_AUTH_SECRET,
  baseUrl: config.BETTER_AUTH_URL,
  trustedOrigins: [config.CORS_ORIGIN],
});
const annotationsService = createAnnotationsService({
  db,
  repo: createAnnotationsRepository(),
});
const usersService = createUsersService({
  db,
  repo: createUsersRepository(),
  annotationsService: () => annotationsService,
});

const app = createApp({
  corsOrigin: config.CORS_ORIGIN,
  logger: createLogger('test'),
  capabilities: DEFAULT_CAPABILITIES,
  auth,
  usersService,
  annotationsService,
});

const createdUserIds: string[] = [];

afterAll(async () => {
  for (const userId of createdUserIds) {
    await db.delete(annotations).where(eq(annotations.userId, userId));
    await db.delete(userCourseChapters).where(eq(userCourseChapters.userId, userId));
    await db.delete(outboxEvents).where(eq(outboxEvents.aggregateId, userId));
    await db.delete(userProfiles).where(eq(userProfiles.userId, userId));
    await db.delete(users).where(eq(users.id, userId));
  }
  await pool.end();
});

function extractSessionCookie(setCookieHeader: string | null): string {
  if (!setCookieHeader) {
    throw new Error('Expected Set-Cookie header from auth sign-up');
  }
  const match = setCookieHeader.match(/better-auth\.session_token=[^;]+/);
  if (!match) {
    throw new Error(`Session cookie not found in Set-Cookie: ${setCookieHeader}`);
  }
  return match[0];
}

async function signUpTestUser(label: string): Promise<{ userId: string; cookie: string }> {
  const email = `annot-${label}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}@qrim.test`;
  const res = await app.request('/api/auth/sign-up/email', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email,
      password: 'CorrectHorseBatteryStaple123!',
      name: `User ${label}`,
    }),
  });
  expect(res.status).toBe(200);
  const body = (await res.json()) as { user: { id: string } };
  createdUserIds.push(body.user.id);
  return {
    userId: body.user.id,
    cookie: extractSessionCookie(res.headers.get('set-cookie')),
  };
}

describe('Annotations & Notebook Chapters integration', () => {
  test('unauthenticated requests return 401 RFC 9457 ProblemDetails', async () => {
    const res = await app.request('/v1/annotations');
    expect(res.status).toBe(401);
    const problem = ProblemDetailsSchema.parse(await res.json());
    expect(problem.code).toBe('UNAUTHORIZED');
  });

  test('annotation CRUD, backlinks, cross-user 403, chapters, and /v1/me/export', async () => {
    const alice = await signUpTestUser('alice');
    const bob = await signUpTestUser('bob');

    // Validation failure -> 422
    const invalidRes = await app.request('/v1/annotations', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: alice.cookie,
      },
      body: JSON.stringify({
        kind: 'invalid_kind',
        targetType: 'theory',
        targetId: 'present-tense',
      }),
    });
    expect(invalidRes.status).toBe(422);

    // Create side-by-side note with {#block-id}, TextQuoteSelector, and wikilink
    const createRes = await app.request('/v1/annotations', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: alice.cookie,
      },
      body: JSON.stringify({
        kind: 'note',
        targetType: 'theory',
        targetId: 'present-tense',
        blockId: 'rule-ger',
        selector: {
          exact: 'nous mangeons',
          prefix: 'For example, ',
          suffix: ' uses an extra e',
        },
        noteMarkdown: 'Keep the soft g! See [[lesson:a1-food|Food Lesson]].',
      }),
    });
    expect(createRes.status).toBe(201);
    const created = AnnotationSchema.parse(await createRes.json());
    expect(created.blockId).toBe('rule-ger');
    expect(created.outboundLinks).toEqual([
      { targetType: 'lesson', targetId: 'a1-food', label: 'Food Lesson' },
    ]);

    // Filter annotations by targetType/targetId/kind
    const listRes = await app.request(
      '/v1/annotations?targetType=theory&targetId=present-tense&kind=note',
      { headers: { Cookie: alice.cookie } },
    );
    expect(listRes.status).toBe(200);
    const listPage = AnnotationPageSchema.parse(await listRes.json());
    expect(listPage.items.some((a) => a.id === created.id)).toBe(true);

    // Backlinks query finds the note linking to lesson:a1-food
    const backlinksRes = await app.request(
      '/v1/annotations/backlinks?targetType=lesson&targetId=a1-food',
      { headers: { Cookie: alice.cookie } },
    );
    expect(backlinksRes.status).toBe(200);
    const backlinksPage = AnnotationPageSchema.parse(await backlinksRes.json());
    expect(backlinksPage.items.map((a) => a.id)).toContain(created.id);

    // Bob cannot update or delete Alice's annotation -> 403
    const bobPatchRes = await app.request(`/v1/annotations/${created.id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Cookie: bob.cookie,
      },
      body: JSON.stringify({ noteMarkdown: 'Hacked' }),
    });
    expect(bobPatchRes.status).toBe(403);

    const bobDeleteRes = await app.request(`/v1/annotations/${created.id}`, {
      method: 'DELETE',
      headers: { Cookie: bob.cookie },
    });
    expect(bobDeleteRes.status).toBe(403);

    // Alice updates her annotation
    const patchRes = await app.request(`/v1/annotations/${created.id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Cookie: alice.cookie,
      },
      body: JSON.stringify({
        noteMarkdown: 'Updated mnemonic [[lesson:a1-food|Food Lesson]]',
      }),
    });
    expect(patchRes.status).toBe(200);
    const updated = AnnotationSchema.parse(await patchRes.json());
    expect(updated.noteMarkdown).toContain('Updated mnemonic');

    // Personal notebook chapters CRUD
    const courseId = '01950000-0000-7000-8000-000000000100';
    const createChapterRes = await app.request(`/v1/courses/${courseId}/chapters`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: alice.cookie,
      },
      body: JSON.stringify({
        slug: 'ger-verbs-notes',
        title: '-ger Verbs Personal Summary',
        markdownSource: '# Summary {#summary-1}\n\nAlways add **e** before **-ons**.',
        position: 1,
      }),
    });
    expect(createChapterRes.status).toBe(201);
    const chapter = UserCourseChapterSchema.parse(await createChapterRes.json());
    expect(chapter.compiledDoc.type).toBe('doc');

    // Duplicate slug -> 409
    const dupChapterRes = await app.request(`/v1/courses/${courseId}/chapters`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: alice.cookie,
      },
      body: JSON.stringify({
        slug: 'ger-verbs-notes',
        title: 'Duplicate',
        markdownSource: '',
        position: 2,
      }),
    });
    expect(dupChapterRes.status).toBe(409);

    // List chapters
    const listChaptersRes = await app.request(`/v1/courses/${courseId}/chapters`, {
      headers: { Cookie: alice.cookie },
    });
    expect(listChaptersRes.status).toBe(200);
    const chaptersList = UserCourseChapterListSchema.parse(await listChaptersRes.json());
    expect(chaptersList.items).toHaveLength(1);

    // Bob cannot patch Alice's chapter -> 403
    const bobChapterRes = await app.request(`/v1/courses/${courseId}/chapters/${chapter.id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Cookie: bob.cookie,
      },
      body: JSON.stringify({ title: 'Steal' }),
    });
    expect(bobChapterRes.status).toBe(403);

    // GET /v1/me/export includes annotations and userCourseChapters
    const exportRes = await app.request('/v1/me/export', {
      headers: { Cookie: alice.cookie },
    });
    expect(exportRes.status).toBe(200);
    const exportBundle = AccountExportBundleSchema.parse(await exportRes.json());
    expect(exportBundle.annotations.some((a) => a.id === created.id)).toBe(true);
    expect(exportBundle.userCourseChapters.some((ch) => ch.id === chapter.id)).toBe(true);

    // Soft-delete annotation & chapter -> 204, then 404 on subsequent patch
    const delAnnotRes = await app.request(`/v1/annotations/${created.id}`, {
      method: 'DELETE',
      headers: { Cookie: alice.cookie },
    });
    expect(delAnnotRes.status).toBe(204);

    const afterDelRes = await app.request(`/v1/annotations/${created.id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Cookie: alice.cookie,
      },
      body: JSON.stringify({ noteMarkdown: 'Gone' }),
    });
    expect(afterDelRes.status).toBe(404);

    const delChapterRes = await app.request(`/v1/courses/${courseId}/chapters/${chapter.id}`, {
      method: 'DELETE',
      headers: { Cookie: alice.cookie },
    });
    expect(delChapterRes.status).toBe(204);
  });
});
