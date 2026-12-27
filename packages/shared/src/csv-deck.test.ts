import { describe, expect, test } from 'bun:test';
import { CsvParseError, parseCsv, serializeCsv } from './csv';
import {
  deckExportBundleToCsv,
  deckExportBundleToMarkdown,
  parseCsvDeck,
  reviewLogsToCsv,
  reviewLogsToJsonl,
} from './csv-deck';
import type { DeckExportBundle } from './csv-deck';
import type { ReviewLogEntry } from './srs';

describe('RFC 4180 CSV parser & serializer', () => {
  test('parses basic unquoted fields with LF and CRLF', () => {
    const csvLf = 'front,back\nchat,cat\nchien,dog';
    const parsedLf = parseCsv(csvLf);
    expect(parsedLf).toEqual([
      { fields: ['front', 'back'], lineNumber: 1 },
      { fields: ['chat', 'cat'], lineNumber: 2 },
      { fields: ['chien', 'dog'], lineNumber: 3 },
    ]);

    const csvCrlf = 'front,back\r\nchat,cat\r\nchien,dog\r\n';
    const parsedCrlf = parseCsv(csvCrlf);
    expect(parsedCrlf).toEqual([
      { fields: ['front', 'back'], lineNumber: 1 },
      { fields: ['chat', 'cat'], lineNumber: 2 },
      { fields: ['chien', 'dog'], lineNumber: 3 },
    ]);
  });

  test('handles quoted commas, newlines, and escaped quotes', () => {
    const input = [
      'front,back',
      '"bonjour, le monde","hello, world"',
      '"first line\nsecond line",multiline',
      '"he said ""salut!""",quote test',
    ].join('\r\n');

    const records = parseCsv(input);
    expect(records).toHaveLength(4);
    expect(records[1]?.fields).toEqual(['bonjour, le monde', 'hello, world']);
    expect(records[2]?.fields).toEqual(['first line\nsecond line', 'multiline']);
    expect(records[3]?.fields).toEqual(['he said "salut!"', 'quote test']);
  });

  test('throws CsvParseError on unclosed quotes with line number', () => {
    const input = 'front,back\n"unclosed quote,cat\nchien,dog';
    expect(() => parseCsv(input)).toThrow(CsvParseError);
    try {
      parseCsv(input);
    } catch (err) {
      expect(err).toBeInstanceOf(CsvParseError);
      expect((err as CsvParseError).row).toBe(2);
    }
  });

  test('throws CsvParseError on unexpected characters after closing quote', () => {
    const input = 'front,back\n"chat"invalid,cat';
    expect(() => parseCsv(input)).toThrow(CsvParseError);
    try {
      parseCsv(input);
    } catch (err) {
      expect(err).toBeInstanceOf(CsvParseError);
      expect((err as CsvParseError).row).toBe(2);
    }
  });

  test('serializes fields with quotes, commas, newlines and spaces', () => {
    const rows = [
      ['front', 'back', 'tags'],
      ['chat', 'cat', 'pos:noun'],
      ['bonjour, monde', 'hello, world', ''],
      ['he said "yes"', 'line 1\nline 2', ' user:spaced '],
    ];
    const serialized = serializeCsv(rows);
    const roundTripped = parseCsv(serialized);
    expect(roundTripped.map((r) => r.fields)).toEqual(rows);
  });
});

describe('parseCsvDeck', () => {
  test('parses standard header names case-insensitively', () => {
    const csv = [
      'FRONT,Back,TAGS,ACCEPTED_ANSWERS',
      'chat,cat,pos:noun;cefr:A1,le chat;chat',
      'manger,to eat,pos:verb;cefr:A1,manger;to eat',
    ].join('\n');

    const result = parseCsvDeck(csv, {
      title: 'French 101',
      languageCode: 'fr',
    });

    expect(result.deck.title).toBe('French 101');
    expect(result.deck.languageCode).toBe('fr');
    expect(result.cards).toHaveLength(2);

    expect(result.cards[0]?.front).toBe('chat');
    expect(result.cards[0]?.back).toBe('cat');
    expect(result.cards[0]?.facets).toEqual({
      pos: 'noun',
      cefr: 'A1',
      topics: [],
      grammar: [],
      userTags: [],
    });
    expect(result.cards[0]?.acceptedAnswers).toEqual(['le chat', 'chat']);
  });

  test('parses alternative headers (term, translation, translations)', () => {
    const csv = ['term,translations,tags', 'pomme,apple,topic:food/fruit;user:fruits'].join('\n');

    const result = parseCsvDeck(csv, {
      title: 'Fruits',
      languageCode: 'fr',
    });

    expect(result.cards[0]?.front).toBe('pomme');
    expect(result.cards[0]?.back).toBe('apple');
    expect(result.cards[0]?.facets.topics).toEqual(['topic:food/fruit']);
    expect(result.cards[0]?.facets.userTags).toEqual(['user:fruits']);
  });

  test('parses positional mode (hasHeader: false)', () => {
    const csv = ['pomme,apple,pos:noun,pomme;apple', 'pain,bread,pos:noun,pain;bread'].join('\n');

    const result = parseCsvDeck(csv, {
      title: 'Food',
      languageCode: 'fr',
      hasHeader: false,
    });

    expect(result.cards).toHaveLength(2);
    expect(result.cards[0]?.front).toBe('pomme');
    expect(result.cards[0]?.back).toBe('apple');
    expect(result.cards[0]?.facets.pos).toBe('noun');
    expect(result.cards[1]?.front).toBe('pain');
  });

  test('expands variants with expandVariants: true (default)', () => {
    const csv = [
      'front,back,tags',
      'mang[er/ez],to eat,pos:verb;cefr:A1',
      'petit(e),small,pos:adjective',
    ].join('\n');

    const result = parseCsvDeck(csv, {
      title: 'Verbs & Adjectives',
      languageCode: 'fr',
      expandVariants: true,
    });

    expect(result.expandedVariantsCount).toBe(4); // 2 + 2
    expect(result.cards[0]?.front).toBe('manger');
    expect(result.cards[0]?.acceptedAnswers).toEqual(['manger', 'mangez', 'to eat']);
    expect(result.cards[1]?.front).toBe('petit');
    expect(result.cards[1]?.acceptedAnswers).toEqual(['petit', 'petite', 'small']);
  });

  test('disables variant expansion with expandVariants: false', () => {
    const csv = ['front,back,tags', 'mang[er/ez],to eat,pos:verb'].join('\n');

    const result = parseCsvDeck(csv, {
      title: 'Verbs',
      languageCode: 'fr',
      expandVariants: false,
    });

    expect(result.expandedVariantsCount).toBe(0);
    expect(result.cards[0]?.front).toBe('mang[er/ez]');
    expect(result.cards[0]?.acceptedAnswers).toEqual(['mang[er/ez]', 'to eat']);
  });

  test('throws CsvParseError on missing required headers', () => {
    const csv = 'tags,notes\npos:verb,test';
    try {
      parseCsvDeck(csv, { title: 'Test', languageCode: 'fr' });
      expect().fail('Expected CsvParseError');
    } catch (err) {
      expect(err).toBeInstanceOf(CsvParseError);
      expect((err as CsvParseError).message).toContain('missing required "front" or "term" column');
      expect((err as CsvParseError).row).toBe(1);
    }
  });

  test('throws CsvParseError on missing front/back data row with exact row number', () => {
    const csv = ['front,back,tags', 'chat,cat,pos:noun', ',missing front,pos:noun'].join('\n');

    try {
      parseCsvDeck(csv, { title: 'Test', languageCode: 'fr' });
      expect().fail('Expected CsvParseError');
    } catch (err) {
      expect(err).toBeInstanceOf(CsvParseError);
      expect((err as CsvParseError).message).toContain('Malformed CSV at row 3');
      expect((err as CsvParseError).row).toBe(3);
    }
  });
});

describe('Lossless round-trip export and import', () => {
  test('round-trips deck cards, accepted answers, and facets losslessly', () => {
    const bundle: DeckExportBundle = {
      deck: {
        id: '11111111-1111-4111-8111-111111111111',
        userId: 'user-1',
        languageCode: 'fr',
        title: 'Lossless Roundtrip Deck',
        description: 'Test deck description',
        isPublic: false,
        createdAt: '2026-12-24T12:00:00.000Z',
        updatedAt: '2026-12-24T12:00:00.000Z',
      },
      cards: [
        {
          id: '22222222-2222-4222-8222-222222222222',
          deckId: '11111111-1111-4111-8111-111111111111',
          senseId: null,
          front: 'manger',
          back: 'to eat',
          acceptedAnswers: ['manger', 'to eat', 'eat'],
          facets: {
            pos: 'verb',
            cefr: 'A1',
            topics: ['topic:food/meals', 'topic:daily-life'],
            grammar: ['grammar:fr/present'],
            userTags: ['user:essential', 'user:irregular'],
          },
          position: 0,
          createdAt: '2026-12-24T12:00:00.000Z',
          updatedAt: '2026-12-24T12:00:00.000Z',
        },
        {
          id: '33333333-3333-4333-8333-333333333333',
          deckId: '11111111-1111-4111-8111-111111111111',
          senseId: null,
          front: 'eau, une',
          back: 'water, a "drink"',
          acceptedAnswers: ['eau', 'water'],
          facets: {
            pos: 'noun',
            topics: ['topic:food/drink'],
            grammar: [],
            userTags: [],
          },
          position: 1,
          createdAt: '2026-12-24T12:00:00.000Z',
          updatedAt: '2026-12-24T12:00:00.000Z',
        },
      ],
      facets: [],
      exportedAt: '2026-12-24T12:00:00.000Z',
    };

    const csvOutput = deckExportBundleToCsv(bundle);
    const reimported = parseCsvDeck(csvOutput, {
      title: bundle.deck.title,
      languageCode: bundle.deck.languageCode,
      expandVariants: false,
    });

    expect(reimported.cards).toHaveLength(2);

    expect(reimported.cards[0]?.front).toBe(bundle.cards[0]?.front ?? '');
    expect(reimported.cards[0]?.back).toBe(bundle.cards[0]?.back ?? '');
    expect(reimported.cards[0]?.acceptedAnswers).toEqual(bundle.cards[0]?.acceptedAnswers ?? []);
    expect(reimported.cards[0]?.facets).toEqual(
      bundle.cards[0]?.facets ?? { topics: [], grammar: [], userTags: [] },
    );

    expect(reimported.cards[1]?.front).toBe(bundle.cards[1]?.front ?? '');
    expect(reimported.cards[1]?.back).toBe(bundle.cards[1]?.back ?? '');
    expect(reimported.cards[1]?.acceptedAnswers).toEqual(bundle.cards[1]?.acceptedAnswers ?? []);
    expect(reimported.cards[1]?.facets.pos).toBe(bundle.cards[1]?.facets.pos);
    expect(reimported.cards[1]?.facets.topics).toEqual(bundle.cards[1]?.facets.topics ?? []);
  });

  test('exports deck to markdown with YAML frontmatter and GFM table', () => {
    const bundle: DeckExportBundle = {
      deck: {
        id: '11111111-1111-4111-8111-111111111111',
        userId: 'user-1',
        languageCode: 'fr',
        title: 'Markdown Test Deck',
        description: '',
        isPublic: true,
        createdAt: '2026-12-24T12:00:00.000Z',
        updatedAt: '2026-12-24T12:00:00.000Z',
      },
      cards: [
        {
          id: '22222222-2222-4222-8222-222222222222',
          deckId: '11111111-1111-4111-8111-111111111111',
          senseId: null,
          front: 'un | deux',
          back: 'one | two',
          acceptedAnswers: ['un', 'deux'],
          facets: { pos: 'noun', topics: [], grammar: [], userTags: [] },
          position: 0,
          createdAt: '2026-12-24T12:00:00.000Z',
          updatedAt: '2026-12-24T12:00:00.000Z',
        },
      ],
      facets: [],
      exportedAt: '2026-12-24T12:00:00.000Z',
    };

    const md = deckExportBundleToMarkdown(bundle);
    expect(md).toContain('title: Markdown Test Deck');
    expect(md).toContain('languageCode: fr');
    expect(md).toContain('| Front | Back | Tags | Accepted Answers |');
    expect(md).toContain('un \\| deux');
  });
});

describe('Review logs export', () => {
  const sampleLog: ReviewLogEntry = {
    reviewId: '123e4567-e89b-12d3-a456-426614174000',
    userId: 'user-123',
    cardId: '123e4567-e89b-12d3-a456-426614174001',
    targetItemType: 'deck_card',
    targetItemId: '123e4567-e89b-12d3-a456-426614174002',
    targetRevision: null,
    reviewTime: '2026-12-24T10:00:00.000Z',
    dayCutoffOffsetMins: 240,
    timezone: 'UTC',
    rating: 3,
    stateBefore: 'new',
    stateAfter: 'review',
    reviewType: 'scheduled',
    elapsedSeconds: 12,
    scheduledIntervalDays: 3,
    dBefore: 5,
    sBefore: 1.5,
    dAfter: 4.8,
    sAfter: 4.2,
    schedulerId: 'fsrs-6',
    paramsHash: 'default-v1',
    skillTemplate: 'receptive_recall',
    direction: 'l2_to_l1',
    durationMs: 4500,
    answerGiven: 'chat',
    correct: true,
    hintUsed: false,
    clientId: 'web-pwa',
    createdAt: '2026-12-24T10:00:00.000Z',
  };

  test('exports review logs to JSONL', () => {
    const jsonl = reviewLogsToJsonl([sampleLog]);
    const lines = jsonl.trim().split('\n');
    expect(lines).toHaveLength(1);
    const parsed = JSON.parse(lines[0] ?? '');
    expect(parsed.reviewId).toBe(sampleLog.reviewId);
    expect(parsed.rating).toBe(3);
  });

  test('exports review logs to CSV', () => {
    const csv = reviewLogsToCsv([sampleLog]);
    const records = parseCsv(csv);
    expect(records).toHaveLength(2); // header + 1 row
    expect(records[0]?.fields).toContain('reviewId');
    expect(records[0]?.fields).toContain('rating');
    expect(records[1]?.fields[0]).toBe(sampleLog.reviewId);
    expect(records[1]?.fields[9]).toBe('3');
  });
});
