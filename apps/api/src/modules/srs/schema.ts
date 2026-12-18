import { sql } from 'drizzle-orm';
import {
  boolean,
  doublePrecision,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

export const cards = pgTable(
  'cards',
  {
    id: uuid().primaryKey(),
    userId: text().notNull(),
    deckId: uuid(),
    targetItemType: text().notNull(),
    targetItemId: uuid().notNull(),
    targetRevision: text(),
    senseId: uuid(),
    lexemeId: uuid(),
    siblingGroupKey: text(),
    skillTemplate: text().notNull(),
    direction: text().notNull(),
    state: text().notNull().default('new'),
    stability: doublePrecision().notNull().default(0),
    difficulty: doublePrecision().notNull().default(0),
    reps: integer().notNull().default(0),
    lapses: integer().notNull().default(0),
    scheduledDays: integer().notNull().default(0),
    learningStep: integer().notNull().default(0),
    dueAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    lastReviewAt: timestamp({ withTimezone: true }),
    buriedUntil: timestamp({ withTimezone: true }),
    suspended: boolean().notNull().default(false),
    schedulerId: text().notNull().default('fsrs-6'),
    paramsHash: text().notNull(),
    desiredRetention: doublePrecision().notNull().default(0.9),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp({ withTimezone: true }),
  },
  (table) => [
    uniqueIndex('cards_user_target_skill_dir_uidx')
      .on(
        table.userId,
        table.targetItemType,
        table.targetItemId,
        table.skillTemplate,
        table.direction,
      )
      .where(sql`${table.deletedAt} is null`),
    index('cards_user_due_idx').on(table.userId, table.dueAt, table.id),
    index('cards_user_deck_idx').on(table.userId, table.deckId),
    index('cards_user_sense_idx').on(table.userId, table.senseId),
    index('cards_user_lexeme_idx').on(table.userId, table.lexemeId),
    index('cards_user_sibling_group_idx').on(table.userId, table.siblingGroupKey),
  ],
);

/**
 * Append-only immutable review history used for FSRS-6 parameter fitting,
 * retention analytics, and conflict-free offline batch sync (deduplicated on review_id).
 */
export const reviewLog = pgTable(
  'review_log',
  {
    reviewId: uuid().primaryKey(),
    userId: text().notNull(),
    cardId: uuid()
      .notNull()
      .references(() => cards.id, { onDelete: 'restrict' }),
    targetItemType: text().notNull(),
    targetItemId: uuid().notNull(),
    targetRevision: text(),
    reviewTime: timestamp({ withTimezone: true }).notNull(),
    dayCutoffOffsetMins: integer().notNull(),
    timezone: text().notNull(),
    rating: integer().notNull(),
    stateBefore: text().notNull(),
    stateAfter: text().notNull(),
    reviewType: text().notNull().default('scheduled'),
    elapsedSeconds: integer().notNull().default(0),
    scheduledIntervalDays: integer().notNull().default(0),
    dBefore: doublePrecision().notNull(),
    sBefore: doublePrecision().notNull(),
    dAfter: doublePrecision().notNull(),
    sAfter: doublePrecision().notNull(),
    schedulerId: text().notNull().default('fsrs-6'),
    paramsHash: text().notNull(),
    skillTemplate: text().notNull(),
    direction: text().notNull(),
    durationMs: integer().notNull().default(0),
    answerGiven: text(),
    correct: boolean(),
    hintUsed: boolean().notNull().default(false),
    clientId: text(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('review_log_user_time_idx').on(table.userId, table.reviewTime, table.reviewId),
    index('review_log_card_time_idx').on(table.cardId, table.reviewTime),
    index('review_log_user_type_idx').on(table.userId, table.reviewType),
  ],
);

export type CardRow = typeof cards.$inferSelect;
export type NewCardRow = typeof cards.$inferInsert;
export type ReviewLogRow = typeof reviewLog.$inferSelect;
export type NewReviewLogRow = typeof reviewLog.$inferInsert;
