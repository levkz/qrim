import type { LoadoutFilters, LoadoutSessionConfig, LoadoutSources } from '@qrim/shared';
import {
  boolean,
  index,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

export const loadouts = pgTable(
  'loadouts',
  {
    id: uuid().primaryKey(),
    userId: text().notNull(),
    slug: text(),
    name: text().notNull(),
    description: text().notNull().default(''),
    isPinned: boolean().notNull().default(false),
    isPublic: boolean().notNull().default(false),
    sources: jsonb().$type<LoadoutSources>().notNull(),
    filters: jsonb().$type<LoadoutFilters>().notNull(),
    session: jsonb().$type<LoadoutSessionConfig>().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp({ withTimezone: true }),
  },
  (table) => [
    index('loadouts_user_idx').on(table.userId),
    uniqueIndex('loadouts_user_slug_idx').on(table.userId, table.slug),
  ],
);

export type LoadoutRow = typeof loadouts.$inferSelect;
export type NewLoadoutRow = typeof loadouts.$inferInsert;
