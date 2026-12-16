import { integer, pgTable, text, timestamp } from 'drizzle-orm/pg-core';

export const userProfiles = pgTable('user_profiles', {
  userId: text('user_id').primaryKey(),
  displayName: text('display_name').notNull(),
  timezone: text('timezone').notNull().default('UTC'),
  dayCutoffOffsetMins: integer('day_cutoff_offset_mins').notNull().default(240),
  nativeLanguages: text('native_languages').array().notNull().default([]),
  learningLanguages: text('learning_languages').array().notNull().default([]),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export type UserProfileRow = typeof userProfiles.$inferSelect;
export type NewUserProfileRow = typeof userProfiles.$inferInsert;
