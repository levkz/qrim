import { normalizeNfc } from './lexicon';
import type { ReviewRating } from './srs';

/** Minimum Unicode-codepoint Levenshtein similarity considered a `close` typo. */
export const CLOSE_SIMILARITY_THRESHOLD = 0.7;

/** Diacritic evaluation policy for typed answers. */
export type AccentGradingMode = 'approximate' | 'strict';

/** Outcome classification produced by {@link gradeTypedAnswer}. */
export type TypedAnswerOutcome = 'exact' | 'accent_mismatch' | 'close' | 'incorrect';

export type GradeTypedAnswerInput = {
  userAnswer: string;
  expectedAnswer: string;
  acceptedAnswers?: ReadonlyArray<string>;
  accentMode?: AccentGradingMode;
};

export type TypedAnswerGradeResult = {
  outcome: TypedAnswerOutcome;
  suggestedRating: ReviewRating;
  accentWarning: boolean;
  similarity: number;
  distance: number;
  matchedAnswer: string;
  normalizedInput: string;
  normalizedExpected: string;
  acceptedSynonyms: ReadonlyArray<string>;
};

type CandidateEntry = {
  display: string;
  lower: string;
  stripped: string;
  codepoints: ReadonlyArray<string>;
};

function normalizeAnswer(value: string): string {
  return normalizeNfc(value).replace(/\s+/g, ' ');
}

function stripDiacritics(value: string): string {
  return value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .normalize('NFC');
}

function levenshteinDistance(a: ReadonlyArray<string>, b: ReadonlyArray<string>): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) {
    return n;
  }
  if (n === 0) {
    return m;
  }

  let prev: number[] = Array.from({ length: n + 1 }, (_, j) => j);
  let curr: number[] = Array.from({ length: n + 1 }, () => 0);

  for (let i = 1; i <= m; i += 1) {
    curr[0] = i;
    const ai = a[i - 1];
    for (let j = 1; j <= n; j += 1) {
      const bj = b[j - 1];
      const cost = ai === bj ? 0 : 1;
      const deletion = (prev[j] ?? 0) + 1;
      const insertion = (curr[j - 1] ?? 0) + 1;
      const substitution = (prev[j - 1] ?? 0) + cost;
      curr[j] = Math.min(deletion, insertion, substitution);
    }
    const swap = prev;
    prev = curr;
    curr = swap;
  }

  return prev[n] ?? 0;
}

function computeSimilarity(
  inputCodepoints: ReadonlyArray<string>,
  candidateCodepoints: ReadonlyArray<string>,
): { distance: number; similarity: number } {
  const distance = levenshteinDistance(inputCodepoints, candidateCodepoints);
  const maxLen = Math.max(inputCodepoints.length, candidateCodepoints.length);
  const similarity = maxLen === 0 ? 1 : (maxLen - distance) / maxLen;
  return { distance, similarity };
}

function buildCandidates(
  expectedAnswer: string,
  acceptedAnswers: ReadonlyArray<string>,
): ReadonlyArray<CandidateEntry> {
  const seen = new Set<string>();
  const candidates: CandidateEntry[] = [];

  for (const raw of [expectedAnswer, ...acceptedAnswers]) {
    const display = normalizeAnswer(raw);
    if (display.length === 0) {
      continue;
    }
    const lower = display.toLowerCase();
    if (seen.has(lower)) {
      continue;
    }
    seen.add(lower);
    candidates.push({
      display,
      lower,
      stripped: stripDiacritics(lower),
      codepoints: Array.from(lower),
    });
  }

  return candidates;
}

function otherSynonyms(
  candidates: ReadonlyArray<CandidateEntry>,
  matchedLower: string,
): ReadonlyArray<string> {
  return candidates.filter((candidate) => candidate.lower !== matchedLower).map((c) => c.display);
}

/**
 * Pure, NFC-normalized typed-answer grader supporting accepted synonyms/variants,
 * Unicode-codepoint Levenshtein similarity, and `approximate` vs `strict` diacritic modes.
 *
 * Rating suggestions:
 * - `exact` -> `3` (Good), `accentWarning: false`
 * - `accent_mismatch` (`approximate` mode only) -> `3` (Good), `accentWarning: true`
 * - `close` (similarity `>= 0.7`) -> `2` (Hard), `accentWarning: false`
 * - `incorrect` (similarity `< 0.7`) -> `1` (Again), `accentWarning: false`
 */
export function gradeTypedAnswer(input: GradeTypedAnswerInput): TypedAnswerGradeResult {
  const accentMode: AccentGradingMode = input.accentMode ?? 'approximate';
  const normalizedInput = normalizeAnswer(input.userAnswer);
  const normalizedExpected = normalizeAnswer(input.expectedAnswer);
  const candidates = buildCandidates(input.expectedAnswer, input.acceptedAnswers ?? []);

  const primaryCandidate = candidates[0];
  if (!primaryCandidate) {
    return {
      outcome: 'incorrect',
      suggestedRating: 1,
      accentWarning: false,
      similarity: 0,
      distance: Array.from(normalizedInput).length,
      matchedAnswer: normalizedExpected,
      normalizedInput,
      normalizedExpected,
      acceptedSynonyms: [],
    };
  }

  if (normalizedInput.length === 0) {
    return {
      outcome: 'incorrect',
      suggestedRating: 1,
      accentWarning: false,
      similarity: 0,
      distance: primaryCandidate.codepoints.length,
      matchedAnswer: primaryCandidate.display,
      normalizedInput,
      normalizedExpected,
      acceptedSynonyms: otherSynonyms(candidates, primaryCandidate.lower),
    };
  }

  const inputLower = normalizedInput.toLowerCase();
  const inputCodepoints = Array.from(inputLower);

  // 1. Exact NFC match (case-insensitive) against expected answer or any accepted synonym.
  for (const candidate of candidates) {
    if (inputLower === candidate.lower) {
      return {
        outcome: 'exact',
        suggestedRating: 3,
        accentWarning: false,
        similarity: 1,
        distance: 0,
        matchedAnswer: candidate.display,
        normalizedInput,
        normalizedExpected,
        acceptedSynonyms: otherSynonyms(candidates, candidate.lower),
      };
    }
  }

  // 2. Approximate diacritic-only mismatch (skipped entirely in `strict` mode).
  if (accentMode === 'approximate') {
    const inputStripped = stripDiacritics(inputLower);
    let bestAccentMatch: {
      candidate: CandidateEntry;
      distance: number;
      similarity: number;
    } | null = null;

    for (const candidate of candidates) {
      if (inputStripped !== candidate.stripped) {
        continue;
      }
      const metrics = computeSimilarity(inputCodepoints, candidate.codepoints);
      if (
        !bestAccentMatch ||
        metrics.similarity > bestAccentMatch.similarity ||
        (metrics.similarity === bestAccentMatch.similarity &&
          metrics.distance < bestAccentMatch.distance)
      ) {
        bestAccentMatch = { candidate, ...metrics };
      }
    }

    if (bestAccentMatch) {
      return {
        outcome: 'accent_mismatch',
        suggestedRating: 3,
        accentWarning: true,
        similarity: bestAccentMatch.similarity,
        distance: bestAccentMatch.distance,
        matchedAnswer: bestAccentMatch.candidate.display,
        normalizedInput,
        normalizedExpected,
        acceptedSynonyms: otherSynonyms(candidates, bestAccentMatch.candidate.lower),
      };
    }
  }

  // 3. Closest candidate by Unicode-codepoint Levenshtein similarity.
  let bestCandidate: {
    candidate: CandidateEntry;
    distance: number;
    similarity: number;
  } | null = null;

  for (const candidate of candidates) {
    const metrics = computeSimilarity(inputCodepoints, candidate.codepoints);
    if (
      !bestCandidate ||
      metrics.similarity > bestCandidate.similarity ||
      (metrics.similarity === bestCandidate.similarity && metrics.distance < bestCandidate.distance)
    ) {
      bestCandidate = { candidate, ...metrics };
    }
  }

  const chosen = bestCandidate ?? {
    candidate: primaryCandidate,
    distance: primaryCandidate.codepoints.length,
    similarity: 0,
  };
  const isClose = chosen.similarity >= CLOSE_SIMILARITY_THRESHOLD;

  return {
    outcome: isClose ? 'close' : 'incorrect',
    suggestedRating: isClose ? 2 : 1,
    accentWarning: false,
    similarity: chosen.similarity,
    distance: chosen.distance,
    matchedAnswer: chosen.candidate.display,
    normalizedInput,
    normalizedExpected,
    acceptedSynonyms: otherSynonyms(candidates, chosen.candidate.lower),
  };
}
