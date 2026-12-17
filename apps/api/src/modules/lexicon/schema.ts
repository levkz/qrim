import {
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

export const languages = pgTable(
  'languages',
  {
    id: uuid().primaryKey(),
    bcp47Code: text().notNull(),
    variety: text().notNull().default(''),
    script: text().notNull().default(''),
    name: text().notNull(),
    nativeName: text(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('languages_code_variety_script_uidx').on(
      table.bcp47Code,
      table.variety,
      table.script,
    ),
  ],
);

export const concepts = pgTable('concepts', {
  id: uuid().primaryKey(),
  slug: text().unique(),
  domainNote: text(),
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
});

export const lexemes = pgTable(
  'lexemes',
  {
    id: uuid().primaryKey(),
    languageId: uuid()
      .notNull()
      .references(() => languages.id),
    lemma: text().notNull(),
    pos: text().notNull(),
    attributes: jsonb().$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp({ withTimezone: true }),
  },
  (table) => [index('lexemes_lang_lemma_idx').on(table.languageId, table.lemma)],
);

export const forms = pgTable(
  'forms',
  {
    id: uuid().primaryKey(),
    lexemeId: uuid()
      .notNull()
      .references(() => lexemes.id, { onDelete: 'cascade' }),
    surface: text().notNull(),
    features: jsonb().$type<Record<string, string>>().notNull().default({}),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('forms_lexeme_idx').on(table.lexemeId)],
);

export const senses = pgTable(
  'senses',
  {
    id: uuid().primaryKey(),
    lexemeId: uuid()
      .notNull()
      .references(() => lexemes.id, { onDelete: 'cascade' }),
    conceptId: uuid().references(() => concepts.id),
    gloss: text().notNull(),
    register: text(),
    cefr: text(),
    frequencyRank: integer(),
    attributes: jsonb().$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp({ withTimezone: true }),
  },
  (table) => [
    index('senses_lexeme_idx').on(table.lexemeId),
    index('senses_concept_idx').on(table.conceptId),
  ],
);

export const examples = pgTable('examples', {
  id: uuid().primaryKey(),
  languageId: uuid()
    .notNull()
    .references(() => languages.id),
  text: text().notNull(),
  translation: text(),
  provenance: text().notNull(),
  license: text().notNull(),
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
});

export const exampleSenses = pgTable(
  'example_senses',
  {
    exampleId: uuid()
      .notNull()
      .references(() => examples.id, { onDelete: 'cascade' }),
    senseId: uuid()
      .notNull()
      .references(() => senses.id, { onDelete: 'cascade' }),
  },
  (table) => [primaryKey({ columns: [table.exampleId, table.senseId] })],
);

export const pronunciations = pgTable(
  'pronunciations',
  {
    id: uuid().primaryKey(),
    lexemeId: uuid().references(() => lexemes.id, { onDelete: 'cascade' }),
    formId: uuid().references(() => forms.id, { onDelete: 'cascade' }),
    ipa: text(),
    variety: text(),
    speakerId: text(),
    audioUrl: text(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('pronunciations_lexeme_idx').on(table.lexemeId)],
);

export type LanguageRow = typeof languages.$inferSelect;
export type NewLanguageRow = typeof languages.$inferInsert;
export type ConceptRow = typeof concepts.$inferSelect;
export type NewConceptRow = typeof concepts.$inferInsert;
export type LexemeRow = typeof lexemes.$inferSelect;
export type NewLexemeRow = typeof lexemes.$inferInsert;
export type FormRow = typeof forms.$inferSelect;
export type NewFormRow = typeof forms.$inferInsert;
export type SenseRow = typeof senses.$inferSelect;
export type NewSenseRow = typeof senses.$inferInsert;
export type ExampleRow = typeof examples.$inferSelect;
export type NewExampleRow = typeof examples.$inferInsert;
export type PronunciationRow = typeof pronunciations.$inferSelect;
export type NewPronunciationRow = typeof pronunciations.$inferInsert;
