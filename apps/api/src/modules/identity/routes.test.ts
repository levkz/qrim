import { describe, expect, test } from 'bun:test';
import {
  CreatePatResponseSchema,
  OAuthProvidersResponseSchema,
  PatListResponseSchema,
  ProblemDetailsSchema,
} from '@qrim/shared';
import { createApp } from '../../app';
import type { Database, Transaction } from '../../db/client';
import { createLogger } from '../../lib/logger';
import { DEFAULT_CAPABILITIES } from '../system';
import type { UsersService } from '../users';
import type { QrimAuth } from './auth';
import type { ActivePatWithUser, PatRepository } from './repository';
import type { PatRow } from './schema';
import { createIdentityService } from './service';

function makeTestApp() {
  const store = new Map<string, PatRow>();
  const now = new Date('2026-12-18T10:00:00.000Z');

  const fakeTx = {
    insert() {
      return {
        values() {
          return Promise.resolve();
        },
      };
    },
  } as unknown as Transaction;

  const db = {
    async transaction<T>(fn: (tx: Transaction) => Promise<T>): Promise<T> {
      return fn(fakeTx);
    },
  } as unknown as Database;

  const repo: PatRepository = {
    async create(_db, row) {
      const created: PatRow = {
        id: row.id,
        userId: row.userId,
        name: row.name,
        prefix: row.prefix,
        tokenHash: row.tokenHash,
        scopes: row.scopes,
        lastUsedAt: row.lastUsedAt ?? null,
        expiresAt: row.expiresAt ?? null,
        revokedAt: row.revokedAt ?? null,
        createdAt: row.createdAt ?? now,
      };
      store.set(created.id, created);
      return created;
    },
    async listByUserId(_db, userId) {
      return Array.from(store.values()).filter((r) => r.userId === userId);
    },
    async findById(_db, id) {
      return store.get(id) ?? null;
    },
    async findByHashWithUser(_db, tokenHash): Promise<ActivePatWithUser | null> {
      const pat = Array.from(store.values()).find((r) => r.tokenHash === tokenHash);
      if (!pat) {
        return null;
      }
      return {
        pat,
        user: {
          id: pat.userId,
          email: `${pat.userId}@qrim.test`,
          name: pat.userId,
        },
      };
    },
    async revoke(_db, id, revokedAt) {
      const existing = store.get(id);
      if (!existing) {
        return null;
      }
      const updated = { ...existing, revokedAt };
      store.set(id, updated);
      return updated;
    },
    async touchLastUsed(_db, id, usedAt) {
      const existing = store.get(id);
      if (existing) {
        store.set(id, { ...existing, lastUsedAt: usedAt });
      }
    },
  };

  const identityService = createIdentityService({ db, repo, now: () => now });

  const mockAuth = {
    api: {
      async getSession({ headers }: { headers: Headers }) {
        const userId = headers.get('x-test-user');
        if (!userId) {
          return null;
        }
        return {
          user: {
            id: userId,
            email: `${userId}@qrim.test`,
            name: userId,
          },
          session: {
            id: `sess-${userId}`,
            expiresAt: new Date('2026-12-31T00:00:00.000Z'),
          },
        };
      },
    },
    async handler() {
      return new Response('ok');
    },
  } as unknown as QrimAuth;

  const usersService: UsersService = {
    async getOrCreateProfile(userId, displayName) {
      return {
        userId,
        displayName,
        timezone: 'UTC',
        dayCutoffOffsetMins: 240,
        nativeLanguages: ['en'],
        learningLanguages: [],
        createdAt: now.toISOString(),
        updatedAt: now.toISOString(),
      };
    },
    async updateProfile(userId) {
      return {
        userId,
        displayName: 'Updated',
        timezone: 'UTC',
        dayCutoffOffsetMins: 240,
        nativeLanguages: ['en'],
        learningLanguages: [],
        createdAt: now.toISOString(),
        updatedAt: now.toISOString(),
      };
    },
    async exportAccount(user) {
      return {
        version: '1.0',
        exportedAt: now.toISOString(),
        user,
        profile: {
          userId: user.id,
          displayName: user.name,
          timezone: 'UTC',
          dayCutoffOffsetMins: 240,
          nativeLanguages: ['en'],
          learningLanguages: [],
          createdAt: now.toISOString(),
          updatedAt: now.toISOString(),
        },
        decks: [],
        smartTags: [],
        loadouts: [],
        srsCards: [],
        reviewLogs: [],
        annotations: [],
        userCourseChapters: [],
      };
    },
  };

  return createApp({
    corsOrigin: 'http://localhost:3000',
    logger: createLogger('test'),
    capabilities: DEFAULT_CAPABILITIES,
    auth: mockAuth,
    identityService,
    oauthProviders: ['github', 'google'],
    usersService,
  });
}

describe('Identity HTTP routes', () => {
  test('GET /v1/auth/providers returns configured OAuth providers with Cache-Control', async () => {
    const app = makeTestApp();
    const res = await app.request('/v1/auth/providers');
    expect(res.status).toBe(200);
    expect(res.headers.get('Cache-Control')).toBe('public, max-age=60');
    const body = OAuthProvidersResponseSchema.parse(await res.json());
    expect(body.providers).toEqual(['github', 'google']);
  });

  test('rejects unauthenticated requests to /v1/me/tokens with 401 RFC 9457 Problem Details', async () => {
    const app = makeTestApp();
    const res = await app.request('/v1/me/tokens');
    expect(res.status).toBe(401);
    const problem = ProblemDetailsSchema.parse(await res.json());
    expect(problem.code).toBe('UNAUTHORIZED');
  });

  test('creates, lists, enforces scopes, and revokes Personal Access Tokens', async () => {
    const app = makeTestApp();

    // 1. Create a PAT with only profile:read via interactive session
    const createRes = await app.request('/v1/me/tokens', {
      method: 'POST',
      headers: {
        'x-test-user': 'user-1',
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        name: 'Readonly CLI',
        scopes: ['profile:read'],
        expiresInDays: 7,
      }),
    });
    expect(createRes.status).toBe(201);
    const created = CreatePatResponseSchema.parse(await createRes.json());

    // 2. Authenticate with PAT on allowed endpoint (GET /v1/me requires profile:read)
    const meRes = await app.request('/v1/me', {
      headers: {
        authorization: `Bearer ${created.plaintextToken}`,
      },
    });
    expect(meRes.status).toBe(200);

    // 3. Reject PAT on endpoint lacking required scope (PATCH /v1/me/profile requires profile:write)
    const patchRes = await app.request('/v1/me/profile', {
      method: 'PATCH',
      headers: {
        authorization: `Bearer ${created.plaintextToken}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({ displayName: 'Blocked' }),
    });
    expect(patchRes.status).toBe(403);
    const forbidden = ProblemDetailsSchema.parse(await patchRes.json());
    expect(forbidden.code).toBe('FORBIDDEN');

    // 4. Reject PAT on /v1/me/tokens (requires tokens:manage)
    const tokensWithPatRes = await app.request('/v1/me/tokens', {
      headers: {
        authorization: `Bearer ${created.plaintextToken}`,
      },
    });
    expect(tokensWithPatRes.status).toBe(403);

    // 5. List PATs via interactive session
    const listRes = await app.request('/v1/me/tokens', {
      headers: { 'x-test-user': 'user-1' },
    });
    expect(listRes.status).toBe(200);
    const listBody = PatListResponseSchema.parse(await listRes.json());
    expect(listBody.items).toHaveLength(1);
    expect(listBody.items[0]?.id).toBe(created.token.id);

    // 6. Revoke PAT via interactive session
    const revokeRes = await app.request(`/v1/me/tokens/${created.token.id}`, {
      method: 'DELETE',
      headers: { 'x-test-user': 'user-1' },
    });
    expect(revokeRes.status).toBe(204);

    // 7. Revoked PAT is rejected with 401
    const afterRevokeRes = await app.request('/v1/me', {
      headers: {
        authorization: `Bearer ${created.plaintextToken}`,
      },
    });
    expect(afterRevokeRes.status).toBe(401);
  });
});
