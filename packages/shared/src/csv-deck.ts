import { z } from 'zod';
import { AnnotationSchema, UserCourseChapterSchema } from './annotations';
import { expandVariants } from './crds-importer';
import { CsvParseError, parseCsv, serializeCsv } from './csv';
import {
  type CreateDeckCardInput,
  type CreateDeckInput,
  DeckCardSchema,
  DeckDetailSchema,
  DeckSchema,
  SmartTagSchema,
} from './decks';
import { FacetAggregateSchema, formatFacetsToTags, mapTagsToFacets } from './facets';
import { normalizeNfc } from './lexicon';
import { LoadoutSchema } from './loadouts';
import { type ReviewLogEntry, ReviewLogEntrySchema, SrsCardSchema } from './srs';
import { UserProfileSchema } from './users';

export const CsvImportRequestSchema = z.object({
  csv: z.string().min(1).max(5_000_000),
  title: z.string().trim().min(1).max(160),
  description: z.string().trim().max(1000).optional(),
  languageCode: z.string().trim().min(2).max(32),
  isPublic: z.boolean().default(false),
  hasHeader: z.boolean().default(true),
  expandVariants: z.boolean().default(true),
  enrollSrs: z.boolean().default(true),
});
export type CsvImportRequest = z.infer<typeof CsvImportRequestSchema>;

export const CsvImportResponseSchema = z.object({
  deck: DeckDetailSchema,
  importedCount: z.number().int().nonnegative(),
  expandedVariantsCount: z.number().int().nonnegative(),
});
export type CsvImportResponse = z.infer<typeof CsvImportResponseSchema>;

export const DeckExportBundleSchema = z.object({
  deck: DeckSchema,
  cards: z.array(DeckCardSchema),
  facets: z.array(FacetAggregateSchema),
  exportedAt: z.string().datetime(),
});
export type DeckExportBundle = z.infer<typeof DeckExportBundleSchema>;

export const AccountExportBundleSchema = z.object({
  version: z.literal('1.0'),
  exportedAt: z.string().datetime(),
  user: z.object({
    id: z.string(),
    email: z.string().email(),
    name: z.string(),
  }),
  profile: UserProfileSchema,
  decks: z.array(DeckExportBundleSchema),
  smartTags: z.array(SmartTagSchema),
  loadouts: z.array(LoadoutSchema),
  srsCards: z.array(SrsCardSchema),
  reviewLogs: z.array(ReviewLogEntrySchema),
  annotations: z.array(AnnotationSchema).default([]),
  userCourseChapters: z.array(UserCourseChapterSchema).default([]),
});
export type AccountExportBundle = z.infer<typeof AccountExportBundleSchema>;

export type CsvDeckParseOptions = {
  title: string;
  description?: string;
  languageCode: string;
  isPublic?: boolean;
  hasHeader?: boolean;
  expandVariants?: boolean;
  enrollSrs?: boolean;
};

export type MappedCsvDeck = {
  deck: CreateDeckInput;
  cards: CreateDeckCardInput[];
  expandedVariantsCount: number;
};

/**
 * Parses an RFC 4180 CSV deck into Qrim deck and card inputs.
 * Normalizes input to NFC, expands brackets/parentheses into accepted answers,
 * and maps `;`-separated tags to structured `CardFacets`.
 */
export function parseCsvDeck(csv: string, options: CsvDeckParseOptions): MappedCsvDeck {
  const records = parseCsv(csv);
  if (records.length === 0) {
    throw new CsvParseError('CSV is empty', 1);
  }

  const hasHeader = options.hasHeader ?? true;
  const shouldExpandVariants = options.expandVariants ?? true;
  const enrollSrs = options.enrollSrs ?? true;

  let frontIdx = 0;
  let backIdx = 1;
  let tagsIdx = 2;
  let acceptedIdx = 3;
  let dataRecords = records;

  if (hasHeader) {
    const headerRecord = records[0];
    if (!headerRecord) {
      throw new CsvParseError('CSV is empty', 1);
    }
    const headers = headerRecord.fields.map((f) => f.trim().toLowerCase());

    frontIdx = headers.findIndex((h) => h === 'front' || h === 'term');
    backIdx = headers.findIndex((h) => h === 'back' || h === 'translation' || h === 'translations');
    tagsIdx = headers.findIndex((h) => h === 'tags' || h === 'tag');
    acceptedIdx = headers.findIndex(
      (h) =>
        h === 'accepted_answers' ||
        h === 'acceptedanswers' ||
        h === 'accepted answers' ||
        h === 'accepted_answer',
    );

    if (frontIdx === -1) {
      throw new CsvParseError(
        'CSV header missing required "front" or "term" column',
        headerRecord.lineNumber,
      );
    }
    if (backIdx === -1) {
      throw new CsvParseError(
        'CSV header missing required "back" or "translation" column',
        headerRecord.lineNumber,
      );
    }

    dataRecords = records.slice(1);
  }

  let expandedVariantsCount = 0;
  const cards: CreateDeckCardInput[] = [];

  for (let idx = 0; idx < dataRecords.length; idx++) {
    const record = dataRecords[idx];
    if (!record) continue;

    const rawFront = (record.fields[frontIdx] ?? '').trim();
    const rawBack = (record.fields[backIdx] ?? '').trim();
    const rawTags = tagsIdx >= 0 ? (record.fields[tagsIdx] ?? '').trim() : '';
    const rawAccepted = acceptedIdx >= 0 ? (record.fields[acceptedIdx] ?? '').trim() : '';

    if (rawFront.length === 0 || rawBack.length === 0) {
      throw new CsvParseError(
        `Malformed CSV at row ${record.lineNumber}: missing required front or back field`,
        record.lineNumber,
      );
    }

    const tags =
      rawTags.length > 0
        ? rawTags
            .split(';')
            .map((t) => t.trim())
            .filter(Boolean)
        : [];
    const facets = mapTagsToFacets(tags);

    let front: string;
    let back: string;
    let acceptedAnswers: string[];

    if (shouldExpandVariants) {
      const expandedFront = expandVariants(rawFront);
      front = expandedFront[0] ?? normalizeNfc(rawFront);
      expandedVariantsCount += expandedFront.length;

      const expandedBack = expandVariants(rawBack);
      back = expandedBack.join('; ');

      const rawAcceptedList =
        rawAccepted.length > 0
          ? rawAccepted
              .split(';')
              .map((a) => a.trim())
              .filter(Boolean)
          : [];
      const expandedExplicit = rawAcceptedList.flatMap((a) => expandVariants(a));

      acceptedAnswers =
        expandedExplicit.length > 0
          ? Array.from(new Set(expandedExplicit))
          : Array.from(new Set([...expandedFront, ...expandedBack]));
    } else {
      front = normalizeNfc(rawFront);
      back = normalizeNfc(rawBack);
      const rawAcceptedList =
        rawAccepted.length > 0
          ? rawAccepted
              .split(';')
              .map((a) => normalizeNfc(a.trim()))
              .filter(Boolean)
          : [];
      acceptedAnswers =
        rawAcceptedList.length > 0
          ? Array.from(new Set(rawAcceptedList))
          : Array.from(new Set([front, back]));
    }

    cards.push({
      front,
      back,
      acceptedAnswers,
      facets,
      position: idx,
      enrollSrs,
    });
  }

  return {
    deck: {
      languageCode: normalizeNfc(options.languageCode),
      title: normalizeNfc(options.title),
      description: normalizeNfc(options.description ?? ''),
      isPublic: options.isPublic ?? false,
    },
    cards,
    expandedVariantsCount,
  };
}

/**
 * Exports a `DeckExportBundle` into an RFC 4180 CSV string with header `front,back,tags,accepted_answers`.
 * Losslessly round-trips through `parseCsvDeck`.
 */
export function deckExportBundleToCsv(bundle: DeckExportBundle): string {
  const header = ['front', 'back', 'tags', 'accepted_answers'];
  const rows: string[][] = [header];

  for (const card of bundle.cards) {
    const tags = formatFacetsToTags(card.facets).join(';');
    const accepted = card.acceptedAnswers.join(';');
    rows.push([card.front, card.back, tags, accepted]);
  }

  return serializeCsv(rows);
}

function escapeMarkdownCell(value: string): string {
  return value.replace(/\|/g, '\\|').replace(/\r?\n/g, '<br>');
}

/**
 * Exports a `DeckExportBundle` into Markdown with YAML frontmatter and a GFM table of cards.
 */
export function deckExportBundleToMarkdown(bundle: DeckExportBundle): string {
  const frontmatter = [
    '---',
    `title: ${bundle.deck.title}`,
    `languageCode: ${bundle.deck.languageCode}`,
    `exportedAt: ${bundle.exportedAt}`,
    '---',
    '',
  ].join('\n');

  const tableHeader = ['| Front | Back | Tags | Accepted Answers |', '|---|---|---|---|'].join(
    '\n',
  );

  const rows = bundle.cards.map((card) => {
    const tags = formatFacetsToTags(card.facets).join(';');
    const accepted = card.acceptedAnswers.join(';');
    return `| ${escapeMarkdownCell(card.front)} | ${escapeMarkdownCell(card.back)} | ${escapeMarkdownCell(tags)} | ${escapeMarkdownCell(accepted)} |`;
  });

  return `${frontmatter}${tableHeader}\n${rows.join('\n')}\n`;
}

const REVIEW_LOG_CSV_HEADERS: ReadonlyArray<keyof ReviewLogEntry> = [
  'reviewId',
  'userId',
  'cardId',
  'targetItemType',
  'targetItemId',
  'targetRevision',
  'reviewTime',
  'dayCutoffOffsetMins',
  'timezone',
  'rating',
  'stateBefore',
  'stateAfter',
  'reviewType',
  'elapsedSeconds',
  'scheduledIntervalDays',
  'dBefore',
  'sBefore',
  'dAfter',
  'sAfter',
  'schedulerId',
  'paramsHash',
  'skillTemplate',
  'direction',
  'durationMs',
  'answerGiven',
  'correct',
  'hintUsed',
  'clientId',
  'createdAt',
];

/**
 * Exports an array of `ReviewLogEntry` objects into RFC 4180 CSV format.
 */
export function reviewLogsToCsv(logs: ReadonlyArray<ReviewLogEntry>): string {
  const rows: string[][] = [REVIEW_LOG_CSV_HEADERS.map(String)];

  for (const log of logs) {
    const row = REVIEW_LOG_CSV_HEADERS.map((header) => {
      const val = log[header];
      if (val === null || val === undefined) {
        return '';
      }
      return String(val);
    });
    rows.push(row);
  }

  return serializeCsv(rows);
}

/**
 * Exports an array of `ReviewLogEntry` objects into JSONL format (one JSON object per line).
 */
export function reviewLogsToJsonl(logs: ReadonlyArray<ReviewLogEntry>): string {
  if (logs.length === 0) {
    return '';
  }
  return `${logs.map((log) => JSON.stringify(log)).join('\n')}\n`;
}
