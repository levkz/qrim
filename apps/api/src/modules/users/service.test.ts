import { describe, expect, test } from 'bun:test';
import type { Database } from '../../db/client';
import type { OutboxEventInput } from '../../db/outbox';
import type { UsersRepository } from './repository';
import type { NewUserProfileRow, UserProfileRow } from './schema';
import { createUsersService } from './service';

function makeFakeRepo(): { repo: UsersRepository; store: Map<string, UserProfileRow> } {
  const store = new Map<string, UserProfileRow>();

  const repo: UsersRepository = {
    async findByUserId(_db, userId) {
      return store.get(userId) ?? null;
    },
    async create(_db, row: NewUserProfileRow) {
      const existing = store.get(row.userId);
      if (existing) {
        return existing;
      }
      const now = new Date('2026-12-16T18:00:00.000Z');
      const created: UserProfileRow = {
        userId: row.userId,
        displayName: row.displayName,
        timezone: row.timezone ?? 'UTC',
        dayCutoffOffsetMins: row.dayCutoffOffsetMins ?? 240,
        nativeLanguages: row.nativeLanguages ?? [],
        learningLanguages: row.learningLanguages ?? [],
        createdAt: now,
        updatedAt: now,
      };
      store.set(row.userId, created);
      return created;
    },
    async update(_db, userId, patch) {
      const current = store.get(userId);
      if (!current) {
        return null;
      }
      const updated: UserProfileRow = {
        ...current,
        ...(patch.displayName !== undefined ? { displayName: patch.displayName } : {}),
        ...(patch.timezone !== undefined ? { timezone: patch.timezone } : {}),
        ...(patch.dayCutoffOffsetMins !== undefined
          ? { dayCutoffOffsetMins: patch.dayCutoffOffsetMins }
          : {}),
        ...(patch.nativeLanguages !== undefined ? { nativeLanguages: patch.nativeLanguages } : {}),
        ...(patch.learningLanguages !== undefined
          ? { learningLanguages: patch.learningLanguages }
          : {}),
        updatedAt: new Date('2026-12-16T18:05:00.000Z'),
      };
      store.set(userId, updated);
      return updated;
    },
  };

  return { repo, store };
}

function makeFakeDb(): Database {
  const fakeDb = {
    async transaction<T>(fn: (tx: Database) => Promise<T>): Promise<T> {
      return fn(fakeDb as unknown as Database);
    },
  };
  return fakeDb as unknown as Database;
}

describe('UsersService', () => {
  test('getOrCreateProfile lazily creates a default profile and falls back when name is blank', async () => {
    const { repo } = makeFakeRepo();
    const service = createUsersService({ db: makeFakeDb(), repo });

    const created = await service.getOrCreateProfile('user-1', '   ');
    expect(created.userId).toBe('user-1');
    expect(created.displayName).toBe('Learner');
    expect(created.timezone).toBe('UTC');
    expect(created.dayCutoffOffsetMins).toBe(240);

    const fetched = await service.getOrCreateProfile('user-1', 'Ignored');
    expect(fetched.displayName).toBe('Learner');
  });

  test('updateProfile creates profile if missing, updates fields, and emits outbox event', async () => {
    const { repo } = makeFakeRepo();
    const events: OutboxEventInput[] = [];
    const service = createUsersService({
      db: makeFakeDb(),
      repo,
      async writeOutbox(_tx, event) {
        events.push(event);
        return 'outbox-1';
      },
    });

    const updated = await service.updateProfile('user-2', 'Claire', {
      displayName: 'Claire D.',
      timezone: 'Europe/Paris',
      learningLanguages: ['fr'],
    });

    expect(updated.displayName).toBe('Claire D.');
    expect(updated.timezone).toBe('Europe/Paris');
    expect(updated.learningLanguages).toEqual(['fr']);
    expect(events).toEqual([
      {
        eventType: 'user.profile_updated',
        aggregateId: 'user-2',
        payload: { userId: 'user-2' },
      },
    ]);
  });
});
