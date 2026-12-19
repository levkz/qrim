import type { LexiconSearchQuery } from '@qrim/shared';
import { and, asc, eq, gt, ilike, inArray, isNull, ne, or } from 'drizzle-orm';
import type { Database, Transaction } from '../../db/client';

type Db = Database | Transaction;
import {
  type ConceptRow,
  type ExampleRow,
  type FormRow,
  type LanguageRow,
  type LexemeRow,
  type NewConceptRow,
  type NewExampleRow,
  type NewFormRow,
  type NewLanguageRow,
  type NewLexemeRow,
  type NewPronunciationRow,
  type NewSenseRow,
  type PronunciationRow,
  type SenseRow,
  concepts,
  exampleSenses,
  examples,
  forms,
  languages,
  lexemes,
  pronunciations,
  senses,
} from './schema';

export type SenseWithLexemeRow = {
  sense: SenseRow;
  lexeme: LexemeRow;
  language: LanguageRow;
};

export interface LexiconRepository {
  listLanguages(db: Db): Promise<LanguageRow[]>;
  findLanguageById(db: Db, id: string): Promise<LanguageRow | null>;
  findLanguageByTuple(
    db: Db,
    bcp47Code: string,
    variety: string,
    script: string,
  ): Promise<LanguageRow | null>;
  createLanguage(db: Db, row: NewLanguageRow): Promise<LanguageRow>;

  findConceptById(db: Db, id: string): Promise<ConceptRow | null>;
  findConceptBySlug(db: Db, slug: string): Promise<ConceptRow | null>;
  createConcept(db: Db, row: NewConceptRow): Promise<ConceptRow>;

  createLexeme(db: Db, row: NewLexemeRow): Promise<LexemeRow>;
  createForms(db: Db, rows: NewFormRow[]): Promise<FormRow[]>;
  createSense(db: Db, row: NewSenseRow): Promise<SenseRow>;
  createExample(db: Db, row: NewExampleRow): Promise<ExampleRow>;
  linkExampleSense(db: Db, exampleId: string, senseId: string): Promise<void>;
  createPronunciations(db: Db, rows: NewPronunciationRow[]): Promise<PronunciationRow[]>;

  searchSenses(db: Db, query: LexiconSearchQuery): Promise<SenseWithLexemeRow[]>;
  findSenseWithLexeme(db: Db, senseId: string): Promise<SenseWithLexemeRow | null>;
  findSensesWithLexemesByIds(db: Db, senseIds: string[]): Promise<SenseWithLexemeRow[]>;
  listFormsByLexeme(db: Db, lexemeId: string): Promise<FormRow[]>;
  listPronunciationsByLexeme(db: Db, lexemeId: string): Promise<PronunciationRow[]>;
  listExamplesBySense(db: Db, senseId: string): Promise<ExampleRow[]>;
  listSensesByConcept(
    db: Db,
    conceptId: string,
    excludeSenseId?: string,
  ): Promise<SenseWithLexemeRow[]>;
}

/** Drizzle-backed repository for the lexicon module. */
export function createLexiconRepository(): LexiconRepository {
  return {
    async listLanguages(db) {
      return db.select().from(languages).orderBy(asc(languages.bcp47Code), asc(languages.variety));
    },

    async findLanguageById(db, id) {
      const [row] = await db.select().from(languages).where(eq(languages.id, id)).limit(1);
      return row ?? null;
    },

    async findLanguageByTuple(db, bcp47Code, variety, script) {
      const [row] = await db
        .select()
        .from(languages)
        .where(
          and(
            eq(languages.bcp47Code, bcp47Code),
            eq(languages.variety, variety),
            eq(languages.script, script),
          ),
        )
        .limit(1);
      return row ?? null;
    },

    async createLanguage(db, row) {
      const [created] = await db.insert(languages).values(row).returning();
      if (!created) {
        throw new Error('Failed to insert language');
      }
      return created;
    },

    async findConceptById(db, id) {
      const [row] = await db.select().from(concepts).where(eq(concepts.id, id)).limit(1);
      return row ?? null;
    },

    async findConceptBySlug(db, slug) {
      const [row] = await db.select().from(concepts).where(eq(concepts.slug, slug)).limit(1);
      return row ?? null;
    },

    async createConcept(db, row) {
      const [created] = await db.insert(concepts).values(row).returning();
      if (!created) {
        throw new Error('Failed to insert concept');
      }
      return created;
    },

    async createLexeme(db, row) {
      const [created] = await db.insert(lexemes).values(row).returning();
      if (!created) {
        throw new Error('Failed to insert lexeme');
      }
      return created;
    },

    async createForms(db, rows) {
      if (rows.length === 0) {
        return [];
      }
      return db.insert(forms).values(rows).returning();
    },

    async createSense(db, row) {
      const [created] = await db.insert(senses).values(row).returning();
      if (!created) {
        throw new Error('Failed to insert sense');
      }
      return created;
    },

    async createExample(db, row) {
      const [created] = await db.insert(examples).values(row).returning();
      if (!created) {
        throw new Error('Failed to insert example');
      }
      return created;
    },

    async linkExampleSense(db, exampleId, senseId) {
      await db.insert(exampleSenses).values({ exampleId, senseId }).onConflictDoNothing();
    },

    async createPronunciations(db, rows) {
      if (rows.length === 0) {
        return [];
      }
      return db.insert(pronunciations).values(rows).returning();
    },

    async searchSenses(db, query) {
      const conditions = [isNull(senses.deletedAt), isNull(lexemes.deletedAt)];

      if (query.languageId) {
        conditions.push(eq(lexemes.languageId, query.languageId));
      }
      if (query.bcp47Code) {
        conditions.push(eq(languages.bcp47Code, query.bcp47Code));
      }
      if (query.pos) {
        conditions.push(eq(lexemes.pos, query.pos));
      }
      if (query.cefr) {
        conditions.push(eq(senses.cefr, query.cefr));
      }
      if (query.q && query.q.length > 0) {
        const pattern = `%${query.q}%`;
        const searchCond = or(ilike(lexemes.lemma, pattern), ilike(senses.gloss, pattern));
        if (searchCond) {
          conditions.push(searchCond);
        }
      }
      if (query.cursor) {
        conditions.push(gt(senses.id, query.cursor));
      }

      const rows = await db
        .select({
          sense: senses,
          lexeme: lexemes,
          language: languages,
        })
        .from(senses)
        .innerJoin(lexemes, eq(senses.lexemeId, lexemes.id))
        .innerJoin(languages, eq(lexemes.languageId, languages.id))
        .where(and(...conditions))
        .orderBy(asc(senses.id))
        .limit(query.limit + 1);

      return rows;
    },

    async findSenseWithLexeme(db, senseId) {
      const [row] = await db
        .select({
          sense: senses,
          lexeme: lexemes,
          language: languages,
        })
        .from(senses)
        .innerJoin(lexemes, eq(senses.lexemeId, lexemes.id))
        .innerJoin(languages, eq(lexemes.languageId, languages.id))
        .where(and(eq(senses.id, senseId), isNull(senses.deletedAt), isNull(lexemes.deletedAt)))
        .limit(1);
      return row ?? null;
    },

    async findSensesWithLexemesByIds(db, senseIds) {
      if (senseIds.length === 0) {
        return [];
      }
      return db
        .select({
          sense: senses,
          lexeme: lexemes,
          language: languages,
        })
        .from(senses)
        .innerJoin(lexemes, eq(senses.lexemeId, lexemes.id))
        .innerJoin(languages, eq(lexemes.languageId, languages.id))
        .where(
          and(inArray(senses.id, senseIds), isNull(senses.deletedAt), isNull(lexemes.deletedAt)),
        );
    },

    async listFormsByLexeme(db, lexemeId) {
      return db.select().from(forms).where(eq(forms.lexemeId, lexemeId)).orderBy(asc(forms.id));
    },

    async listPronunciationsByLexeme(db, lexemeId) {
      return db
        .select()
        .from(pronunciations)
        .where(eq(pronunciations.lexemeId, lexemeId))
        .orderBy(asc(pronunciations.id));
    },

    async listExamplesBySense(db, senseId) {
      const rows = await db
        .select({ example: examples })
        .from(exampleSenses)
        .innerJoin(examples, eq(exampleSenses.exampleId, examples.id))
        .where(eq(exampleSenses.senseId, senseId))
        .orderBy(asc(examples.id));
      return rows.map((r) => r.example);
    },

    async listSensesByConcept(db, conceptId, excludeSenseId) {
      const conditions = [
        eq(senses.conceptId, conceptId),
        isNull(senses.deletedAt),
        isNull(lexemes.deletedAt),
      ];
      if (excludeSenseId) {
        conditions.push(ne(senses.id, excludeSenseId));
      }
      return db
        .select({
          sense: senses,
          lexeme: lexemes,
          language: languages,
        })
        .from(senses)
        .innerJoin(lexemes, eq(senses.lexemeId, lexemes.id))
        .innerJoin(languages, eq(lexemes.languageId, languages.id))
        .where(and(...conditions))
        .orderBy(asc(senses.id));
    },
  };
}
