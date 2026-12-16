import type { UpdateUserProfile } from '@qrim/shared';
import { eq } from 'drizzle-orm';
import type { Database, Transaction } from '../../db/client';
import { type NewUserProfileRow, type UserProfileRow, userProfiles } from './schema';

export type DbExecutor = Database | Transaction;

export interface UsersRepository {
  findByUserId(db: DbExecutor, userId: string): Promise<UserProfileRow | null>;
  create(db: DbExecutor, row: NewUserProfileRow): Promise<UserProfileRow>;
  update(db: DbExecutor, userId: string, patch: UpdateUserProfile): Promise<UserProfileRow | null>;
}

/**
 * Creates the Drizzle repository for `user_profiles`.
 */
export function createUsersRepository(): UsersRepository {
  return {
    async findByUserId(db, userId) {
      const [row] = await db
        .select()
        .from(userProfiles)
        .where(eq(userProfiles.userId, userId))
        .limit(1);
      return row ?? null;
    },

    async create(db, row) {
      const [inserted] = await db
        .insert(userProfiles)
        .values(row)
        .onConflictDoNothing({ target: userProfiles.userId })
        .returning();

      if (inserted) {
        return inserted;
      }

      const [existing] = await db
        .select()
        .from(userProfiles)
        .where(eq(userProfiles.userId, row.userId))
        .limit(1);

      if (!existing) {
        throw new Error(`Failed to create or fetch profile for user ${row.userId}`);
      }
      return existing;
    },

    async update(db, userId, patch) {
      const updates: Partial<NewUserProfileRow> = {
        updatedAt: new Date(),
      };
      if (patch.displayName !== undefined) {
        updates.displayName = patch.displayName;
      }
      if (patch.timezone !== undefined) {
        updates.timezone = patch.timezone;
      }
      if (patch.dayCutoffOffsetMins !== undefined) {
        updates.dayCutoffOffsetMins = patch.dayCutoffOffsetMins;
      }
      if (patch.nativeLanguages !== undefined) {
        updates.nativeLanguages = patch.nativeLanguages;
      }
      if (patch.learningLanguages !== undefined) {
        updates.learningLanguages = patch.learningLanguages;
      }

      const [updated] = await db
        .update(userProfiles)
        .set(updates)
        .where(eq(userProfiles.userId, userId))
        .returning();

      return updated ?? null;
    },
  };
}
