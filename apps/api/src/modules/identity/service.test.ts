import { describe, expect, test } from 'bun:test';
import { createId } from '@qrim/shared';
import type { Database, Transaction } from '../../db/client';
import { ForbiddenError, NotFoundError } from '../../lib/errors';
import { buildSocialProvidersConfig, getEnabledOAuthProviders } from './auth';
import type { ActivePatWithUser, PatRepository } from './repository';
import type { PatRow } from './schema';
import { PAT_TOKEN_PREFIX, createIdentityService } from './service';

function makeFakeIdentityContext(initialNow = new Date('2026-12-18T10:00:00.000Z')) {
  let currentNow = initialNow;
  const store = new Map<string, PatRow>();
  const outbox: Array<{ eventType: string; aggregateId: string; payload: unknown }> = [];

  const fakeTx = {
    insert() {
      return {
        values(val: { eventType: string; aggregateId: string; payload: unknown }) {
          outbox.push(val);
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
        createdAt: row.createdAt ?? currentNow,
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
          name: `User ${pat.userId}`,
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

  const service = createIdentityService({
    db,
    repo,
    now: () => currentNow,
  });

  return {
    service,
    store,
    outbox,
    setNow(next: Date) {
      currentNow = next;
    },
  };
}

describe('OAuth provider config helpers', () => {
  test('extracts configured GitHub and Google credentials only when both id and secret are present', () => {
    const empty = buildSocialProvidersConfig({
      GITHUB_CLIENT_ID: 'gh-only-id',
    });
    expect(getEnabledOAuthProviders(empty)).toEqual([]);

    const both = buildSocialProvidersConfig({
      GITHUB_CLIENT_ID: 'gh-id',
      GITHUB_CLIENT_SECRET: 'gh-secret',
      GOOGLE_CLIENT_ID: 'google-id',
      GOOGLE_CLIENT_SECRET: 'google-secret',
    });
    expect(getEnabledOAuthProviders(both)).toEqual(['github', 'google']);
  });
});

describe('IdentityService (Personal Access Tokens)', () => {
  test('createPat generates qrim_pat_ token, hashes it, deduplicates scopes, and emits outbox event', async () => {
    const ctx = makeFakeIdentityContext();
    const res = await ctx.service.createPat('user-1', {
      name: 'crds CLI',
      scopes: ['srs:read', 'srs:write', 'srs:read'],
      expiresInDays: 30,
    });

    expect(res.plaintextToken.startsWith(PAT_TOKEN_PREFIX)).toBe(true);
    expect(res.token.prefix).toBe(res.plaintextToken.slice(0, 16));
    expect(res.token.scopes).toEqual(['srs:read', 'srs:write']);
    expect(res.token.expiresAt).toBe('2027-01-17T10:00:00.000Z');
    expect(res.token.revokedAt).toBeNull();

    const stored = ctx.store.get(res.token.id);
    expect(stored).toBeDefined();
    expect(stored?.tokenHash).not.toBe(res.plaintextToken);
    expect(stored?.tokenHash).toHaveLength(64);
    expect(ctx.outbox.map((e) => e.eventType)).toEqual(['identity.pat_created']);
  });

  test('verifyPat validates active tokens, updates lastUsedAt, and rejects revoked or expired tokens', async () => {
    const ctx = makeFakeIdentityContext(new Date('2026-12-18T10:00:00.000Z'));
    const created = await ctx.service.createPat('user-1', {
      name: 'MCP client',
      scopes: ['decks:read'],
      expiresInDays: 1,
    });

    expect(await ctx.service.verifyPat('not_a_pat')).toBeNull();

    const verified = await ctx.service.verifyPat(created.plaintextToken);
    expect(verified).toEqual({
      user: {
        id: 'user-1',
        email: 'user-1@qrim.test',
        name: 'User user-1',
      },
      tokenId: created.token.id,
      scopes: ['decks:read'],
    });
    expect(ctx.store.get(created.token.id)?.lastUsedAt?.toISOString()).toBe(
      '2026-12-18T10:00:00.000Z',
    );

    // Advance past expiration (1 day)
    ctx.setNow(new Date('2026-12-19T10:00:01.000Z'));
    expect(await ctx.service.verifyPat(created.plaintextToken)).toBeNull();

    // Create non-expiring token and revoke it
    ctx.setNow(new Date('2026-12-18T10:00:00.000Z'));
    const permanent = await ctx.service.createPat('user-1', {
      name: 'Permanent',
      scopes: ['profile:read'],
    });
    const revoked = await ctx.service.revokePat('user-1', permanent.token.id);
    expect(revoked.revokedAt).toBe('2026-12-18T10:00:00.000Z');
    expect(await ctx.service.verifyPat(permanent.plaintextToken)).toBeNull();
  });

  test('revokePat enforces ownership and throws NotFoundError for unknown IDs', async () => {
    const ctx = makeFakeIdentityContext();
    const created = await ctx.service.createPat('user-1', {
      name: 'My Token',
      scopes: ['tokens:manage'],
    });

    await expect(ctx.service.revokePat('user-2', created.token.id)).rejects.toBeInstanceOf(
      ForbiddenError,
    );
    await expect(ctx.service.revokePat('user-1', createId())).rejects.toBeInstanceOf(NotFoundError);
  });
});
