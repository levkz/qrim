import { desc, eq } from 'drizzle-orm';
import type { Database, Transaction } from '../../db/client';
import { type NewPatRow, type PatRow, personalAccessTokens, users } from './schema';

export type ActivePatWithUser = {
  pat: PatRow;
  user: {
    id: string;
    email: string;
    name: string;
  };
};

export interface PatRepository {
  create(db: Database | Transaction, row: NewPatRow): Promise<PatRow>;
  listByUserId(db: Database | Transaction, userId: string): Promise<PatRow[]>;
  findById(db: Database | Transaction, id: string): Promise<PatRow | null>;
  findByHashWithUser(
    db: Database | Transaction,
    tokenHash: string,
  ): Promise<ActivePatWithUser | null>;
  revoke(db: Database | Transaction, id: string, revokedAt: Date): Promise<PatRow | null>;
  touchLastUsed(db: Database | Transaction, id: string, usedAt: Date): Promise<void>;
}

/**
 * Drizzle-backed repository for Personal Access Tokens (`personal_access_tokens`).
 */
export function createPatRepository(): PatRepository {
  return {
    async create(db, row) {
      const [created] = await db.insert(personalAccessTokens).values(row).returning();
      if (!created) {
        throw new Error('Failed to insert personal access token');
      }
      return created;
    },

    async listByUserId(db, userId) {
      return db
        .select()
        .from(personalAccessTokens)
        .where(eq(personalAccessTokens.userId, userId))
        .orderBy(desc(personalAccessTokens.createdAt));
    },

    async findById(db, id) {
      const [row] = await db
        .select()
        .from(personalAccessTokens)
        .where(eq(personalAccessTokens.id, id))
        .limit(1);
      return row ?? null;
    },

    async findByHashWithUser(db, tokenHash) {
      const [row] = await db
        .select({
          pat: personalAccessTokens,
          user: {
            id: users.id,
            email: users.email,
            name: users.name,
          },
        })
        .from(personalAccessTokens)
        .innerJoin(users, eq(personalAccessTokens.userId, users.id))
        .where(eq(personalAccessTokens.tokenHash, tokenHash))
        .limit(1);
      return row ?? null;
    },

    async revoke(db, id, revokedAt) {
      const [updated] = await db
        .update(personalAccessTokens)
        .set({ revokedAt })
        .where(eq(personalAccessTokens.id, id))
        .returning();
      return updated ?? null;
    },

    async touchLastUsed(db, id, usedAt) {
      await db
        .update(personalAccessTokens)
        .set({ lastUsedAt: usedAt })
        .where(eq(personalAccessTokens.id, id));
    },
  };
}
