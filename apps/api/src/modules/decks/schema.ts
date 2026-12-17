import type { CardFacets, SmartTagAst } from '@qrim/shared';
import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';

export const decks = pgTable(
  'decks',
  {
    id: uuid().primaryKey(),
    userId: text().notNull(),
    languageCode: text().notNull(),
    title: text().notNull(),
    description: text().notNull().default(''),
    isPublic: boolean().notNull().default(false),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp({ withTimezone: true }),
  },
  (table) => [index('decks_user_idx').on(table.userId)],
);

export const deckCards = pgTable(
  'deck_cards',
  {
    id: uuid().primaryKey(),
    deckId: uuid()
      .notNull()
      .references(() => decks.id, { onDelete: 'cascade' }),
    senseId: uuid(),
    front: text().notNull(),
    back: text().notNull(),
    acceptedAnswers: text().array().notNull().default([]),
    facets: jsonb()
      .$type<CardFacets>()
      .notNull()
      .default({ topics: [], grammar: [], userTags: [] }),
    position: integer().notNull().default(0),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp({ withTimezone: true }),
  },
  (table) => [index('deck_cards_deck_pos_idx').on(table.deckId, table.position)],
);

export const deckFacets = pgTable(
  'deck_facets',
  {
    deckId: uuid()
      .notNull()
      .references(() => decks.id, { onDelete: 'cascade' }),
    facetKey: text().notNull(),
    facetValue: text().notNull(),
    cardCount: integer().notNull(),
  },
  (table) => [primaryKey({ columns: [table.deckId, table.facetKey, table.facetValue] })],
);

export const smartTags = pgTable(
  'smart_tags',
  {
    id: uuid().primaryKey(),
    userId: text().notNull(),
    name: text().notNull(),
    query: text().notNull(),
    parsedAst: jsonb().$type<SmartTagAst>().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp({ withTimezone: true }),
  },
  (table) => [index('smart_tags_user_idx').on(table.userId)],
);

export type DeckRow = typeof decks.$inferSelect;
export type NewDeckRow = typeof decks.$inferInsert;
export type DeckCardRow = typeof deckCards.$inferSelect;
export type NewDeckCardRow = typeof deckCards.$inferInsert;
export type DeckFacetRow = typeof deckFacets.$inferSelect;
export type SmartTagRow = typeof smartTags.$inferSelect;
export type NewSmartTagRow = typeof smartTags.$inferInsert;
