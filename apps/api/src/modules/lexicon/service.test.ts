import { describe, expect, test } from 'bun:test';
import type { Database } from '../../db/client';
import { ConflictError, NotFoundError } from '../../lib/errors';
import type { LexiconRepository } from './repository';
import type {
  ConceptRow,
  ExampleRow,
  FormRow,
  LanguageRow,
  LexemeRow,
  PronunciationRow,
  SenseRow,
} from './schema';
import { createLexiconService } from './service';

function makeFakeLexiconRepo(): LexiconRepository {
  const langs = new Map<string, LanguageRow>();
  const concepts = new Map<string, ConceptRow>();
  const lexemes = new Map<string, LexemeRow>();
  const forms = new Map<string, FormRow>();
  const senses = new Map<string, SenseRow>();
  const examples = new Map<string, ExampleRow>();
  const exampleSenseLinks: Array<{ exampleId: string; senseId: string }> = [];
  const pronunciations = new Map<string, PronunciationRow>();
  const now = new Date('2026-12-16T18:00:00.000Z');

  return {
    async listLanguages() {
      return Array.from(langs.values());
    },
    async findLanguageById(_db, id) {
      return langs.get(id) ?? null;
    },
    async findLanguageByTuple(_db, bcp47Code, variety, script) {
      for (const l of langs.values()) {
        if (l.bcp47Code === bcp47Code && l.variety === variety && l.script === script) {
          return l;
        }
      }
      return null;
    },
    async createLanguage(_db, row) {
      const created: LanguageRow = {
        id: row.id,
        bcp47Code: row.bcp47Code,
        variety: row.variety ?? '',
        script: row.script ?? '',
        name: row.name,
        nativeName: row.nativeName ?? null,
        createdAt: now,
        updatedAt: now,
      };
      langs.set(created.id, created);
      return created;
    },
    async findConceptById(_db, id) {
      return concepts.get(id) ?? null;
    },
    async findConceptBySlug(_db, slug) {
      for (const c of concepts.values()) {
        if (c.slug === slug) {
          return c;
        }
      }
      return null;
    },
    async createConcept(_db, row) {
      const created: ConceptRow = {
        id: row.id,
        slug: row.slug ?? null,
        domainNote: row.domainNote ?? null,
        createdAt: now,
      };
      concepts.set(created.id, created);
      return created;
    },
    async createLexeme(_db, row) {
      const created: LexemeRow = {
        id: row.id,
        languageId: row.languageId,
        lemma: row.lemma,
        pos: row.pos,
        attributes: row.attributes ?? {},
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      };
      lexemes.set(created.id, created);
      return created;
    },
    async createForms(_db, rows) {
      return rows.map((row) => {
        const created: FormRow = {
          id: row.id,
          lexemeId: row.lexemeId,
          surface: row.surface,
          features: row.features ?? {},
          createdAt: now,
        };
        forms.set(created.id, created);
        return created;
      });
    },
    async createSense(_db, row) {
      const created: SenseRow = {
        id: row.id,
        lexemeId: row.lexemeId,
        conceptId: row.conceptId ?? null,
        gloss: row.gloss,
        register: row.register ?? null,
        cefr: row.cefr ?? null,
        frequencyRank: row.frequencyRank ?? null,
        attributes: row.attributes ?? {},
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      };
      senses.set(created.id, created);
      return created;
    },
    async createExample(_db, row) {
      const created: ExampleRow = {
        id: row.id,
        languageId: row.languageId,
        text: row.text,
        translation: row.translation ?? null,
        provenance: row.provenance,
        license: row.license,
        createdAt: now,
      };
      examples.set(created.id, created);
      return created;
    },
    async linkExampleSense(_db, exampleId, senseId) {
      exampleSenseLinks.push({ exampleId, senseId });
    },
    async createPronunciations(_db, rows) {
      return rows.map((row) => {
        const created: PronunciationRow = {
          id: row.id,
          lexemeId: row.lexemeId ?? null,
          formId: row.formId ?? null,
          ipa: row.ipa ?? null,
          variety: row.variety ?? null,
          speakerId: row.speakerId ?? null,
          audioUrl: row.audioUrl ?? null,
          createdAt: now,
        };
        pronunciations.set(created.id, created);
        return created;
      });
    },
    async searchSenses(_db, query) {
      const results = [];
      for (const sense of senses.values()) {
        const lexeme = lexemes.get(sense.lexemeId);
        if (!lexeme) continue;
        const language = langs.get(lexeme.languageId);
        if (!language) continue;
        if (query.bcp47Code && language.bcp47Code !== query.bcp47Code) continue;
        if (query.pos && lexeme.pos !== query.pos) continue;
        results.push({ sense, lexeme, language });
      }
      return results.slice(0, query.limit + 1);
    },
    async findSenseWithLexeme(_db, senseId) {
      const sense = senses.get(senseId);
      if (!sense) return null;
      const lexeme = lexemes.get(sense.lexemeId);
      if (!lexeme) return null;
      const language = langs.get(lexeme.languageId);
      if (!language) return null;
      return { sense, lexeme, language };
    },
    async findSensesWithLexemesByIds(_db, senseIds) {
      const results = [];
      for (const senseId of senseIds) {
        const sense = senses.get(senseId);
        if (!sense) continue;
        const lexeme = lexemes.get(sense.lexemeId);
        if (!lexeme) continue;
        const language = langs.get(lexeme.languageId);
        if (!language) continue;
        results.push({ sense, lexeme, language });
      }
      return results;
    },
    async listFormsByLexeme(_db, lexemeId) {
      return Array.from(forms.values()).filter((f) => f.lexemeId === lexemeId);
    },
    async listPronunciationsByLexeme(_db, lexemeId) {
      return Array.from(pronunciations.values()).filter((p) => p.lexemeId === lexemeId);
    },
    async listExamplesBySense(_db, senseId) {
      const ids = exampleSenseLinks.filter((l) => l.senseId === senseId).map((l) => l.exampleId);
      return ids.map((id) => examples.get(id)).filter((e): e is ExampleRow => e !== undefined);
    },
    async listSensesByConcept(_db, conceptId, excludeSenseId) {
      const results = [];
      for (const sense of senses.values()) {
        if (sense.conceptId !== conceptId || sense.id === excludeSenseId) continue;
        const lexeme = lexemes.get(sense.lexemeId);
        if (!lexeme) continue;
        const language = langs.get(lexeme.languageId);
        if (!language) continue;
        results.push({ sense, lexeme, language });
      }
      return results;
    },
  };
}

function makeFakeDb(): Database {
  const fakeDb = {
    insert() {
      return {
        values() {
          return Promise.resolve();
        },
      };
    },
    async transaction<T>(fn: (tx: Database) => Promise<T>): Promise<T> {
      return fn(fakeDb as unknown as Database);
    },
  };
  return fakeDb as unknown as Database;
}

describe('LexiconService', () => {
  test('normalizes NFD input to NFC and links synonyms via shared conceptSlug', async () => {
    const repo = makeFakeLexiconRepo();
    const service = createLexiconService({ db: makeFakeDb(), repo });

    const fr = await service.createLanguage({
      bcp47Code: 'fr',
      variety: 'FR',
      script: 'Latn',
      name: 'French',
      nativeName: 'Franc\u0327ais', // NFD cedilla
    });
    expect(fr.nativeName).toBe('Français');

    const manger = await service.createLexeme({
      languageId: fr.id,
      lemma: 'manger',
      pos: 'verb',
      attributes: { conjugationGroup: 1 },
      forms: [{ surface: 'mange\u0301', features: { form: 'past_participle' } }],
      senses: [
        {
          conceptSlug: 'consume-food',
          gloss: 'to eat',
          cefr: 'A1',
          attributes: {},
          examples: [
            {
              text: 'Nous mangeons ensemble.',
              translation: 'We eat together.',
              provenance: 'human',
              license: 'CC-BY-SA-4.0',
            },
          ],
        },
      ],
      pronunciations: [{ ipa: '/mɑ̃.ʒe/' }],
    });

    expect(manger.forms[0]?.surface).toBe('mangé');

    const bouffer = await service.createLexeme({
      languageId: fr.id,
      lemma: 'bouffer',
      pos: 'verb',
      attributes: {},
      forms: [],
      senses: [
        {
          conceptSlug: 'consume-food',
          gloss: 'to chow down (colloquial)',
          register: 'colloquial',
          attributes: {},
          examples: [],
        },
      ],
      pronunciations: [],
    });

    const mangerSenseId = manger.senses[0]?.id;
    expect(mangerSenseId).toBeDefined();
    if (!mangerSenseId) return;

    const detail = await service.getSenseDetail(mangerSenseId);
    expect(detail.synonyms).toHaveLength(1);
    expect(detail.synonyms[0]?.lexeme.lemma).toBe('bouffer');
    expect(detail.examples).toHaveLength(1);
    expect(detail.pronunciations[0]?.ipa).toBe('/mɑ̃.ʒe/');
    expect(bouffer.senses[0]?.conceptId).toBe(manger.senses[0]?.conceptId);
  });

  test('rejects duplicate language tuple with ConflictError and missing sense with NotFoundError', async () => {
    const repo = makeFakeLexiconRepo();
    const service = createLexiconService({ db: makeFakeDb(), repo });

    await service.createLanguage({
      bcp47Code: 'sr',
      variety: '',
      script: 'Cyrl',
      name: 'Serbian (Cyrillic)',
    });

    await expect(
      service.createLanguage({
        bcp47Code: 'sr',
        variety: '',
        script: 'Cyrl',
        name: 'Serbian Duplicate',
      }),
    ).rejects.toBeInstanceOf(ConflictError);

    await expect(
      service.getSenseDetail('01940000-0000-7000-8000-000000000001'),
    ).rejects.toBeInstanceOf(NotFoundError);
  });
});
