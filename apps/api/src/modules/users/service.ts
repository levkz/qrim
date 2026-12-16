import type { UpdateUserProfile, UserProfile } from '@qrim/shared';
import type { Database } from '../../db/client';
import { type OutboxEventInput, writeOutboxEvent } from '../../db/outbox';
import { NotFoundError } from '../../lib/errors';
import type { DbExecutor, UsersRepository } from './repository';
import type { UserProfileRow } from './schema';

export interface UsersService {
  getOrCreateProfile(userId: string, fallbackName: string): Promise<UserProfile>;
  updateProfile(
    userId: string,
    fallbackName: string,
    patch: UpdateUserProfile,
  ): Promise<UserProfile>;
}

export interface CreateUsersServiceDeps {
  db: Database;
  repo: UsersRepository;
  writeOutbox?: (tx: DbExecutor, event: OutboxEventInput) => Promise<string>;
}

function toDto(row: UserProfileRow): UserProfile {
  return {
    userId: row.userId,
    displayName: row.displayName,
    timezone: row.timezone,
    dayCutoffOffsetMins: row.dayCutoffOffsetMins,
    nativeLanguages: row.nativeLanguages,
    learningLanguages: row.learningLanguages,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

/**
 * Creates the `users` domain service handling profile initialization and updates.
 */
export function createUsersService(deps: CreateUsersServiceDeps): UsersService {
  const emitOutbox = deps.writeOutbox ?? writeOutboxEvent;

  return {
    async getOrCreateProfile(userId, fallbackName) {
      const existing = await deps.repo.findByUserId(deps.db, userId);
      if (existing) {
        return toDto(existing);
      }

      const created = await deps.repo.create(deps.db, {
        userId,
        displayName: fallbackName.trim() || 'Learner',
      });
      return toDto(created);
    },

    async updateProfile(userId, fallbackName, patch) {
      return deps.db.transaction(async (tx) => {
        const existing = await deps.repo.findByUserId(tx, userId);
        if (!existing) {
          await deps.repo.create(tx, {
            userId,
            displayName: fallbackName.trim() || 'Learner',
          });
        }

        const updated = await deps.repo.update(tx, userId, patch);
        if (!updated) {
          throw new NotFoundError('UserProfile', userId);
        }

        await emitOutbox(tx, {
          eventType: 'user.profile_updated',
          aggregateId: userId,
          payload: { userId },
        });

        return toDto(updated);
      });
    },
  };
}
