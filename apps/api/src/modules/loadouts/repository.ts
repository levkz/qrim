import { and, asc, desc, eq, gt, isNull } from 'drizzle-orm';
import type { Database, Transaction } from '../../db/client';
import { type LoadoutRow, type NewLoadoutRow, loadouts } from './schema';

type Db = Database | Transaction;

export interface LoadoutsRepository {
  listByUser(
    db: Db,
    userId: string,
    options: { cursor?: string; limit: number },
  ): Promise<LoadoutRow[]>;
  listAllByUser(db: Db, userId: string): Promise<LoadoutRow[]>;
  findById(db: Db, id: string): Promise<LoadoutRow | null>;
  findByUserAndSlug(db: Db, userId: string, slug: string): Promise<LoadoutRow | null>;
  create(db: Db, row: NewLoadoutRow): Promise<LoadoutRow>;
  update(db: Db, id: string, patch: Partial<NewLoadoutRow>): Promise<LoadoutRow | null>;
  softDelete(db: Db, id: string): Promise<boolean>;
}

/** Creates the Drizzle-backed repository for loadouts. */
export function createLoadoutsRepository(): LoadoutsRepository {
  return {
    async listByUser(db, userId, options) {
      const conditions = [eq(loadouts.userId, userId), isNull(loadouts.deletedAt)];
      if (options.cursor) {
        conditions.push(gt(loadouts.id, options.cursor));
      }
      return db
        .select()
        .from(loadouts)
        .where(and(...conditions))
        .orderBy(desc(loadouts.isPinned), asc(loadouts.id))
        .limit(options.limit + 1);
    },

    async listAllByUser(db, userId) {
      return db
        .select()
        .from(loadouts)
        .where(and(eq(loadouts.userId, userId), isNull(loadouts.deletedAt)))
        .orderBy(desc(loadouts.isPinned), asc(loadouts.id));
    },

    async findById(db, id) {
      const [row] = await db
        .select()
        .from(loadouts)
        .where(and(eq(loadouts.id, id), isNull(loadouts.deletedAt)))
        .limit(1);
      return row ?? null;
    },

    async findByUserAndSlug(db, userId, slug) {
      const [row] = await db
        .select()
        .from(loadouts)
        .where(
          and(eq(loadouts.userId, userId), eq(loadouts.slug, slug), isNull(loadouts.deletedAt)),
        )
        .limit(1);
      return row ?? null;
    },

    async create(db, row) {
      const [created] = await db.insert(loadouts).values(row).returning();
      if (!created) {
        throw new Error('Failed to insert loadout');
      }
      return created;
    },

    async update(db, id, patch) {
      const [updated] = await db
        .update(loadouts)
        .set({ ...patch, updatedAt: new Date() })
        .where(and(eq(loadouts.id, id), isNull(loadouts.deletedAt)))
        .returning();
      return updated ?? null;
    },

    async softDelete(db, id) {
      const now = new Date();
      const [deleted] = await db
        .update(loadouts)
        .set({ deletedAt: now, updatedAt: now })
        .where(and(eq(loadouts.id, id), isNull(loadouts.deletedAt)))
        .returning({ id: loadouts.id });
      return Boolean(deleted);
    },
  };
}
