import type { AccountExportBundle, UpdateUserProfile, UserProfile } from '@qrim/shared';
import type { Database } from '../../db/client';
import { type OutboxEventInput, writeOutboxEvent } from '../../db/outbox';
import { NotFoundError } from '../../lib/errors';
import type { AnnotationsService } from '../annotations';
import type { DecksService } from '../decks';
import type { LoadoutsService } from '../loadouts';
import type { SrsService } from '../srs';
import type { DbExecutor, UsersRepository } from './repository';
import type { UserProfileRow } from './schema';

export interface UsersService {
  getOrCreateProfile(userId: string, fallbackName: string): Promise<UserProfile>;
  updateProfile(
    userId: string,
    fallbackName: string,
    patch: UpdateUserProfile,
  ): Promise<UserProfile>;
  exportAccount(user: { id: string; email: string; name: string }): Promise<AccountExportBundle>;
}

export interface CreateUsersServiceDeps {
  db: Database;
  repo: UsersRepository;
  decksService?: DecksService | (() => DecksService);
  srsService?: SrsService | (() => SrsService);
  loadoutsService?: LoadoutsService | (() => LoadoutsService);
  annotationsService?: AnnotationsService | (() => AnnotationsService);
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

    async exportAccount(user) {
      const getDecks =
        typeof deps.decksService === 'function' ? deps.decksService() : deps.decksService;
      const getSrs = typeof deps.srsService === 'function' ? deps.srsService() : deps.srsService;
      const getLoadouts =
        typeof deps.loadoutsService === 'function' ? deps.loadoutsService() : deps.loadoutsService;
      const getAnnotations =
        typeof deps.annotationsService === 'function'
          ? deps.annotationsService()
          : deps.annotationsService;

      const profile = await this.getOrCreateProfile(user.id, user.name);

      const [decks, smartTags, loadouts, srsCards, reviewLogs, annotations, userCourseChapters] =
        await Promise.all([
          getDecks ? getDecks.getUserDecksForExport(user.id) : Promise.resolve([]),
          getDecks ? getDecks.listSmartTags(user.id) : Promise.resolve([]),
          getLoadouts ? getLoadouts.getUserLoadoutsForExport(user.id) : Promise.resolve([]),
          getSrs ? getSrs.getAllUserCards(user.id) : Promise.resolve([]),
          getSrs ? getSrs.exportReviewLogs(user.id) : Promise.resolve([]),
          getAnnotations ? getAnnotations.exportUserAnnotations(user.id) : Promise.resolve([]),
          getAnnotations ? getAnnotations.exportUserCourseChapters(user.id) : Promise.resolve([]),
        ]);

      return {
        version: '1.0',
        exportedAt: new Date().toISOString(),
        user: {
          id: user.id,
          email: user.email,
          name: user.name,
        },
        profile,
        decks,
        smartTags,
        loadouts,
        srsCards,
        reviewLogs,
        annotations,
        userCourseChapters,
      };
    },
  };
}
