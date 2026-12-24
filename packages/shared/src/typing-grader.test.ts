import { describe, expect, test } from 'bun:test';
import {
  type AccentGradingMode,
  CLOSE_SIMILARITY_THRESHOLD,
  type TypedAnswerOutcome,
  gradeTypedAnswer,
} from './typing-grader';

describe('gradeTypedAnswer', () => {
  test.each<{
    name: string;
    userAnswer: string;
    expectedAnswer: string;
    acceptedAnswers?: ReadonlyArray<string>;
    accentMode?: AccentGradingMode;
    expectedOutcome: TypedAnswerOutcome;
    expectedRating: 1 | 2 | 3 | 4;
    expectedAccentWarning: boolean;
    expectedMatched: string;
    expectedSimilarity?: number;
  }>([
    {
      name: 'exact match trimmed and whitespace collapsed',
      userAnswer: '  nous   mangeons  ',
      expectedAnswer: 'nous mangeons',
      expectedOutcome: 'exact',
      expectedRating: 3,
      expectedAccentWarning: false,
      expectedMatched: 'nous mangeons',
      expectedSimilarity: 1,
    },
    {
      name: 'exact match is case-insensitive',
      userAnswer: 'Bonjour',
      expectedAnswer: 'bonjour',
      expectedOutcome: 'exact',
      expectedRating: 3,
      expectedAccentWarning: false,
      expectedMatched: 'bonjour',
      expectedSimilarity: 1,
    },
    {
      name: 'NFC vs NFD normalized exact match',
      userAnswer: 'cafe\u0301',
      expectedAnswer: 'café',
      expectedOutcome: 'exact',
      expectedRating: 3,
      expectedAccentWarning: false,
      expectedMatched: 'café',
      expectedSimilarity: 1,
    },
    {
      name: 'matches accepted synonym exactly',
      userAnswer: 'on mange',
      expectedAnswer: 'nous mangeons',
      acceptedAnswers: ['on mange', 'nous mangeons'],
      expectedOutcome: 'exact',
      expectedRating: 3,
      expectedAccentWarning: false,
      expectedMatched: 'on mange',
      expectedSimilarity: 1,
    },
    {
      name: 'approximate mode flags missing accent as accent_mismatch with Good rating',
      userAnswer: 'cafe',
      expectedAnswer: 'café',
      accentMode: 'approximate',
      expectedOutcome: 'accent_mismatch',
      expectedRating: 3,
      expectedAccentWarning: true,
      expectedMatched: 'café',
      expectedSimilarity: 0.75,
    },
    {
      name: 'approximate mode flags single-char diacritic mismatch as accent_mismatch',
      userAnswer: 'e',
      expectedAnswer: 'é',
      accentMode: 'approximate',
      expectedOutcome: 'accent_mismatch',
      expectedRating: 3,
      expectedAccentWarning: true,
      expectedMatched: 'é',
      expectedSimilarity: 0,
    },
    {
      name: 'approximate mode flags accent mismatch on synonym',
      userAnswer: 'un cafe',
      expectedAnswer: 'café',
      acceptedAnswers: ['un café'],
      accentMode: 'approximate',
      expectedOutcome: 'accent_mismatch',
      expectedRating: 3,
      expectedAccentWarning: true,
      expectedMatched: 'un café',
    },
    {
      name: 'strict mode treats cafe vs café as close via Levenshtein (0.75 >= 0.7)',
      userAnswer: 'cafe',
      expectedAnswer: 'café',
      accentMode: 'strict',
      expectedOutcome: 'close',
      expectedRating: 2,
      expectedAccentWarning: false,
      expectedMatched: 'café',
      expectedSimilarity: 0.75,
    },
    {
      name: 'strict mode treats e vs é as incorrect via Levenshtein (0 < 0.7)',
      userAnswer: 'e',
      expectedAnswer: 'é',
      accentMode: 'strict',
      expectedOutcome: 'incorrect',
      expectedRating: 1,
      expectedAccentWarning: false,
      expectedMatched: 'é',
      expectedSimilarity: 0,
    },
    {
      name: 'strict mode treats multiple accent errors below threshold as incorrect',
      userAnswer: 'a e',
      expectedAnswer: 'à é',
      accentMode: 'strict',
      expectedOutcome: 'incorrect',
      expectedRating: 1,
      expectedAccentWarning: false,
      expectedMatched: 'à é',
    },
    {
      name: 'exact 0.7 similarity boundary (7/10) grades as close',
      userAnswer: 'abcdefgxyz',
      expectedAnswer: 'abcdefghij',
      expectedOutcome: 'close',
      expectedRating: 2,
      expectedAccentWarning: false,
      expectedMatched: 'abcdefghij',
      expectedSimilarity: 0.7,
    },
    {
      name: 'exact 0.7 similarity boundary (14/20) grades as close',
      userAnswer: 'abcdefghijklmnuvwxyz',
      expectedAnswer: 'abcdefghijklmnopqrst',
      expectedOutcome: 'close',
      expectedRating: 2,
      expectedAccentWarning: false,
      expectedMatched: 'abcdefghijklmnopqrst',
      expectedSimilarity: 0.7,
    },
    {
      name: 'below 0.7 similarity (6/10) grades as incorrect',
      userAnswer: 'abcdefwxyz',
      expectedAnswer: 'abcdefghij',
      expectedOutcome: 'incorrect',
      expectedRating: 1,
      expectedAccentWarning: false,
      expectedMatched: 'abcdefghij',
      expectedSimilarity: 0.6,
    },
    {
      name: 'empty input grades as incorrect with similarity 0',
      userAnswer: '',
      expectedAnswer: 'nous mangeons',
      expectedOutcome: 'incorrect',
      expectedRating: 1,
      expectedAccentWarning: false,
      expectedMatched: 'nous mangeons',
      expectedSimilarity: 0,
    },
    {
      name: 'whitespace-only input grades as incorrect with similarity 0',
      userAnswer: '   \t\n  ',
      expectedAnswer: 'café',
      expectedOutcome: 'incorrect',
      expectedRating: 1,
      expectedAccentWarning: false,
      expectedMatched: 'café',
      expectedSimilarity: 0,
    },
    {
      name: 'non-BMP Unicode codepoints are counted as single characters',
      userAnswer: 'a😀cdefghij',
      expectedAnswer: 'abcdefghij',
      expectedOutcome: 'close',
      expectedRating: 2,
      expectedAccentWarning: false,
      expectedMatched: 'abcdefghij',
      expectedSimilarity: 0.9,
    },
  ])('$name', (tc) => {
    const result = gradeTypedAnswer({
      userAnswer: tc.userAnswer,
      expectedAnswer: tc.expectedAnswer,
      ...(tc.acceptedAnswers !== undefined ? { acceptedAnswers: tc.acceptedAnswers } : {}),
      ...(tc.accentMode !== undefined ? { accentMode: tc.accentMode } : {}),
    });

    expect(result.outcome).toBe(tc.expectedOutcome);
    expect(result.suggestedRating).toBe(tc.expectedRating);
    expect(result.accentWarning).toBe(tc.expectedAccentWarning);
    expect(result.matchedAnswer).toBe(tc.expectedMatched);
    if (tc.expectedSimilarity !== undefined) {
      expect(result.similarity).toBeCloseTo(tc.expectedSimilarity, 10);
    }
  });

  test('exposes threshold constant and deduplicates NFC-equivalent accepted synonyms', () => {
    expect(CLOSE_SIMILARITY_THRESHOLD).toBe(0.7);

    const exactSynonym = gradeTypedAnswer({
      userAnswer: 'on mange',
      expectedAnswer: 'nous mangeons',
      acceptedAnswers: ['nous mangeons', 'on mange', 'on mange', 'un cafe\u0301', 'un café'],
    });

    expect(exactSynonym.outcome).toBe('exact');
    expect(exactSynonym.matchedAnswer).toBe('on mange');
    expect(exactSynonym.acceptedSynonyms).toEqual(['nous mangeons', 'un café']);
  });
});
