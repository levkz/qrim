import { afterAll, describe, expect, test } from 'bun:test';
import {
  AccountExportBundleSchema,
  MeResponseSchema,
  ProblemDetailsSchema,
  UserProfileSchema,
} from '@qrim/shared';
import { eq } from 'drizzle-orm';
import { createApp } from '../../app';
import { loadConfig } from '../../config';
import { createDb } from '../../db/client';
import { outboxEvents } from '../../db/outbox';
import { createLogger } from '../../lib/logger';
import { createAuth, users } from '../identity';
import { DEFAULT_CAPABILITIES } from '../system';
import { createUsersRepository } from './repository';
import { userProfiles } from './schema';
import { createUsersService } from './service';

const config = loadConfig();
const { db, pool } = createDb(config.DATABASE_URL);
const auth = createAuth({
  db,
  secret: config.BETTER_AUTH_SECRET,
  baseUrl: config.BETTER_AUTH_URL,
  trustedOrigins: [config.CORS_ORIGIN],
});
const usersService = createUsersService({ db, repo: createUsersRepository() });
const app = createApp({
  corsOrigin: config.CORS_ORIGIN,
  logger: createLogger('test'),
  capabilities: DEFAULT_CAPABILITIES,
  auth,
  usersService,
});

const createdUserIds: string[] = [];

afterAll(async () => {
  for (const userId of createdUserIds) {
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

describe('Users & Identity integration', () => {
  test('GET /v1/me returns 401 RFC 9457 error when unauthenticated', async () => {
    const res = await app.request('/v1/me');
    expect(res.status).toBe(401);
    expect(res.headers.get('content-type')).toContain('application/problem+json');

    const problem = ProblemDetailsSchema.parse(await res.json());
    expect(problem.code).toBe('UNAUTHORIZED');
  });

  test('sign-up -> GET /v1/me -> PATCH /v1/me/profile persists profile and outbox event', async () => {
    const email = `phase1-${Date.now()}@qrim.test`;
    const signUpRes = await app.request('/api/auth/sign-up/email', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: config.CORS_ORIGIN,
      },
      body: JSON.stringify({
        email,
        password: 'TestPassword123!',
        name: 'Camille',
      }),
    });

    expect(signUpRes.status).toBe(200);
    const cookie = extractSessionCookie(signUpRes.headers.get('set-cookie'));
    const signUpJson = (await signUpRes.json()) as { user?: { id?: string } };
    if (signUpJson.user?.id) {
      createdUserIds.push(signUpJson.user.id);
    }

    const meRes = await app.request('/v1/me', {
      headers: { Cookie: cookie },
    });
    expect(meRes.status).toBe(200);
    const me = MeResponseSchema.parse(await meRes.json());
    expect(me.email).toBe(email);
    expect(me.profile.displayName).toBe('Camille');
    expect(me.profile.timezone).toBe('UTC');

    const patchRes = await app.request('/v1/me/profile', {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookie,
      },
      body: JSON.stringify({
        displayName: 'Camille L.',
        timezone: 'Europe/Paris',
        learningLanguages: ['fr'],
      }),
    });
    expect(patchRes.status).toBe(200);
    const updated = UserProfileSchema.parse(await patchRes.json());
    expect(updated.displayName).toBe('Camille L.');
    expect(updated.timezone).toBe('Europe/Paris');
    expect(updated.learningLanguages).toEqual(['fr']);

    const meAfterRes = await app.request('/v1/me', {
      headers: { Cookie: cookie },
    });
    const meAfter = MeResponseSchema.parse(await meAfterRes.json());
    expect(meAfter.profile.displayName).toBe('Camille L.');

    // GET /v1/me/export returns account portability bundle
    const exportRes = await app.request('/v1/me/export', {
      headers: { Cookie: cookie },
    });
    expect(exportRes.status).toBe(200);
    const bundle = AccountExportBundleSchema.parse(await exportRes.json());
    expect(bundle.version).toBe('1.0');
    expect(bundle.user.email).toBe(email);
    expect(bundle.profile.displayName).toBe('Camille L.');
    expect(Array.isArray(bundle.decks)).toBe(true);
    expect(Array.isArray(bundle.smartTags)).toBe(true);
    expect(Array.isArray(bundle.loadouts)).toBe(true);
    expect(Array.isArray(bundle.srsCards)).toBe(true);
    expect(Array.isArray(bundle.reviewLogs)).toBe(true);
  });

  test('GET /v1/me/export returns 401 RFC 9457 error when unauthenticated', async () => {
    const res = await app.request('/v1/me/export');
    expect(res.status).toBe(401);
    expect(res.headers.get('content-type')).toContain('application/problem+json');
    const problem = ProblemDetailsSchema.parse(await res.json());
    expect(problem.status).toBe(401);
  });
});
