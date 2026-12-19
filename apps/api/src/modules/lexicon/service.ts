import {
  type CefrLevel,
  type Concept,
  type ConceptDetail,
  type CreateLanguageInput,
  type CreateLexemeInput,
  type Example,
  type Form,
  type Language,
  type Lexeme,
  type LexemeWithDetails,
  type LexiconSearchQuery,
  type License,
  type PartOfSpeech,
  type Pronunciation,
  type Provenance,
  type Sense,
  type SenseDetail,
  type SensePage,
  type SenseSummary,
  type StudyCardContent,
  createId,
  normalizeNfc,
} from '@qrim/shared';
import type { Database } from '../../db/client';
import { writeOutboxEvent } from '../../db/outbox';
import { ConflictError, NotFoundError } from '../../lib/errors';
import type { LexiconRepository, SenseWithLexemeRow } from './repository';
import type {
  ConceptRow,
  ExampleRow,
  FormRow,
  LanguageRow,
  LexemeRow,
  PronunciationRow,
  SenseRow,
} from './schema';

export interface LexiconService {
  listLanguages(): Promise<Language[]>;
  createLanguage(input: CreateLanguageInput): Promise<Language>;
  createLexeme(input: CreateLexemeInput): Promise<LexemeWithDetails>;
  searchSenses(query: LexiconSearchQuery): Promise<SensePage>;
  getSenseDetail(senseId: string): Promise<SenseDetail>;
  getConceptDetail(conceptId: string): Promise<ConceptDetail>;
  getSensesContentByIds(senseIds: string[]): Promise<Map<string, StudyCardContent>>;
}

export type CreateLexiconServiceDeps = {
  db: Database;
  repo: LexiconRepository;
};

function toLanguage(row: LanguageRow): Language {
  return {
    id: row.id,
    bcp47Code: row.bcp47Code,
    variety: row.variety,
    script: row.script,
    name: row.name,
    nativeName: row.nativeName,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toConcept(row: ConceptRow): Concept {
  return {
    id: row.id,
    slug: row.slug,
    domainNote: row.domainNote,
    createdAt: row.createdAt.toISOString(),
  };
}

function toLexeme(row: LexemeRow): Lexeme {
  return {
    id: row.id,
    languageId: row.languageId,
    lemma: row.lemma,
    pos: row.pos as PartOfSpeech,
    attributes: row.attributes,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toForm(row: FormRow): Form {
  return {
    id: row.id,
    lexemeId: row.lexemeId,
    surface: row.surface,
    features: row.features,
    createdAt: row.createdAt.toISOString(),
  };
}

function toSense(row: SenseRow): Sense {
  return {
    id: row.id,
    lexemeId: row.lexemeId,
    conceptId: row.conceptId,
    gloss: row.gloss,
    register: row.register,
    cefr: (row.cefr as CefrLevel | null) ?? null,
    frequencyRank: row.frequencyRank,
    attributes: row.attributes,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toExample(row: ExampleRow): Example {
  return {
    id: row.id,
    languageId: row.languageId,
    text: row.text,
    translation: row.translation,
    provenance: row.provenance as Provenance,
    license: row.license as License,
    createdAt: row.createdAt.toISOString(),
  };
}

function toPronunciation(row: PronunciationRow): Pronunciation {
  return {
    id: row.id,
    lexemeId: row.lexemeId,
    formId: row.formId,
    ipa: row.ipa,
    variety: row.variety,
    speakerId: row.speakerId,
    audioUrl: row.audioUrl,
    createdAt: row.createdAt.toISOString(),
  };
}

function toSenseSummary(row: SenseWithLexemeRow): SenseSummary {
  return {
    sense: toSense(row.sense),
    lexeme: toLexeme(row.lexeme),
    language: toLanguage(row.language),
  };
}

/**
 * Lexicon domain service: languages, lexemes, forms, senses, concepts, examples, and pronunciations.
 */
export function createLexiconService(deps: CreateLexiconServiceDeps): LexiconService {
  return {
    async listLanguages() {
      const rows = await deps.repo.listLanguages(deps.db);
      return rows.map(toLanguage);
    },

    async createLanguage(input) {
      const bcp47Code = normalizeNfc(input.bcp47Code);
      const variety = normalizeNfc(input.variety);
      const script = normalizeNfc(input.script);
      const existing = await deps.repo.findLanguageByTuple(deps.db, bcp47Code, variety, script);
      if (existing) {
        throw new ConflictError(
          `Language "${bcp47Code}" (variety="${variety}", script="${script}") already exists`,
        );
      }

      const row = await deps.repo.createLanguage(deps.db, {
        id: createId(),
        bcp47Code,
        variety,
        script,
        name: normalizeNfc(input.name),
        nativeName: input.nativeName ? normalizeNfc(input.nativeName) : null,
      });
      return toLanguage(row);
    },

    async createLexeme(input) {
      const language = await deps.repo.findLanguageById(deps.db, input.languageId);
      if (!language) {
        throw new NotFoundError('Language', input.languageId);
      }

      return deps.db.transaction(async (tx) => {
        const lexemeId = createId();
        const lexemeRow = await deps.repo.createLexeme(tx, {
          id: lexemeId,
          languageId: input.languageId,
          lemma: normalizeNfc(input.lemma),
          pos: input.pos,
          attributes: input.attributes,
        });

        const formRows = await deps.repo.createForms(
          tx,
          input.forms.map((f) => ({
            id: createId(),
            lexemeId,
            surface: normalizeNfc(f.surface),
            features: f.features,
          })),
        );

        const senseRows: SenseRow[] = [];
        for (const senseInput of input.senses) {
          let resolvedConceptId: string | null = senseInput.conceptId ?? null;
          if (resolvedConceptId) {
            const concept = await deps.repo.findConceptById(tx, resolvedConceptId);
            if (!concept) {
              throw new NotFoundError('Concept', resolvedConceptId);
            }
          } else if (senseInput.conceptSlug) {
            const slug = normalizeNfc(senseInput.conceptSlug);
            const existingConcept = await deps.repo.findConceptBySlug(tx, slug);
            if (existingConcept) {
              resolvedConceptId = existingConcept.id;
            } else {
              const createdConcept = await deps.repo.createConcept(tx, {
                id: createId(),
                slug,
                domainNote: null,
              });
              resolvedConceptId = createdConcept.id;
            }
          }

          const senseId = createId();
          const createdSense = await deps.repo.createSense(tx, {
            id: senseId,
            lexemeId,
            conceptId: resolvedConceptId,
            gloss: normalizeNfc(senseInput.gloss),
            register: senseInput.register ? normalizeNfc(senseInput.register) : null,
            cefr: senseInput.cefr ?? null,
            frequencyRank: senseInput.frequencyRank ?? null,
            attributes: senseInput.attributes,
          });
          senseRows.push(createdSense);

          for (const exInput of senseInput.examples) {
            const createdExample = await deps.repo.createExample(tx, {
              id: createId(),
              languageId: input.languageId,
              text: normalizeNfc(exInput.text),
              translation: exInput.translation ? normalizeNfc(exInput.translation) : null,
              provenance: exInput.provenance,
              license: exInput.license,
            });
            await deps.repo.linkExampleSense(tx, createdExample.id, senseId);
          }
        }

        const pronunciationRows = await deps.repo.createPronunciations(
          tx,
          input.pronunciations.map((p) => ({
            id: createId(),
            lexemeId,
            formId: null,
            ipa: p.ipa ? normalizeNfc(p.ipa) : null,
            variety: p.variety ? normalizeNfc(p.variety) : null,
            speakerId: p.speakerId ? normalizeNfc(p.speakerId) : null,
            audioUrl: p.audioUrl ?? null,
          })),
        );

        await writeOutboxEvent(tx, {
          eventType: 'lexicon.lexeme_created',
          aggregateId: lexemeId,
          payload: {
            lexemeId,
            languageId: input.languageId,
            lemma: lexemeRow.lemma,
            senseCount: senseRows.length,
          },
        });

        return {
          ...toLexeme(lexemeRow),
          forms: formRows.map(toForm),
          senses: senseRows.map(toSense),
          pronunciations: pronunciationRows.map(toPronunciation),
        };
      });
    },

    async searchSenses(query) {
      const normalizedQuery: LexiconSearchQuery = {
        ...query,
        ...(query.q !== undefined ? { q: normalizeNfc(query.q) } : {}),
      };
      const rows = await deps.repo.searchSenses(deps.db, normalizedQuery);
      const hasMore = rows.length > normalizedQuery.limit;
      const pageRows = hasMore ? rows.slice(0, normalizedQuery.limit) : rows;
      const lastRow = pageRows[pageRows.length - 1];
      return {
        items: pageRows.map(toSenseSummary),
        nextCursor: hasMore && lastRow ? lastRow.sense.id : null,
      };
    },

    async getSenseDetail(senseId) {
      const found = await deps.repo.findSenseWithLexeme(deps.db, senseId);
      if (!found) {
        throw new NotFoundError('Sense', senseId);
      }

      const [formRows, pronunciationRows, exampleRows, conceptRow, synonymRows] = await Promise.all(
        [
          deps.repo.listFormsByLexeme(deps.db, found.lexeme.id),
          deps.repo.listPronunciationsByLexeme(deps.db, found.lexeme.id),
          deps.repo.listExamplesBySense(deps.db, found.sense.id),
          found.sense.conceptId
            ? deps.repo.findConceptById(deps.db, found.sense.conceptId)
            : Promise.resolve(null),
          found.sense.conceptId
            ? deps.repo.listSensesByConcept(deps.db, found.sense.conceptId, found.sense.id)
            : Promise.resolve([]),
        ],
      );

      return {
        sense: toSense(found.sense),
        lexeme: toLexeme(found.lexeme),
        language: toLanguage(found.language),
        forms: formRows.map(toForm),
        concept: conceptRow ? toConcept(conceptRow) : null,
        synonyms: synonymRows.map(toSenseSummary),
        examples: exampleRows.map(toExample),
        pronunciations: pronunciationRows.map(toPronunciation),
      };
    },

    async getConceptDetail(conceptId) {
      const conceptRow = await deps.repo.findConceptById(deps.db, conceptId);
      if (!conceptRow) {
        throw new NotFoundError('Concept', conceptId);
      }
      const senseRows = await deps.repo.listSensesByConcept(deps.db, conceptId);
      return {
        concept: toConcept(conceptRow),
        senses: senseRows.map(toSenseSummary),
      };
    },

    async getSensesContentByIds(senseIds) {
      const result = new Map<string, StudyCardContent>();
      if (senseIds.length === 0) {
        return result;
      }
      const rows = await deps.repo.findSensesWithLexemesByIds(deps.db, senseIds);
      for (const row of rows) {
        result.set(row.sense.id, {
          front: row.lexeme.lemma,
          back: row.sense.gloss,
          acceptedAnswers: [row.lexeme.lemma],
          languageCode: row.language.bcp47Code,
          facets: {
            topics: [],
            grammar: row.sense.cefr ? [`cefr:${row.sense.cefr}`] : [],
            userTags: [],
          },
        });
      }
      return result;
    },
  };
}
