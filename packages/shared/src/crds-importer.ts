import { z } from 'zod';
import type { CreateDeckCardInput, CreateDeckInput } from './decks';
import { mapTagsToFacets } from './facets';
import { normalizeNfc } from './lexicon';

const MAX_EXPANDED_VARIANTS = 64;

/**
 * Expands `crds` authoring shorthand into concrete NFC-normalized strings:
 * - `mang[er/ez/e]` -> `['manger', 'mangez', 'mange']`
 * - `petit(e)` -> `['petit', 'petite']`
 * Supports multiple bracket/parenthesis groups via Cartesian product.
 */
export function expandVariants(pattern: string): string[] {
  const normalized = normalizeNfc(pattern);
  if (normalized.length === 0) {
    return [];
  }

  let results: string[] = [''];
  let i = 0;

  while (i < normalized.length) {
    const ch = normalized[i];
    if (ch === '[') {
      const closeIdx = normalized.indexOf(']', i + 1);
      if (closeIdx !== -1) {
        const inner = normalized.slice(i + 1, closeIdx);
        const options = inner.split('/');
        results = combineVariants(results, options);
        i = closeIdx + 1;
        continue;
      }
    } else if (ch === '(') {
      const closeIdx = normalized.indexOf(')', i + 1);
      if (closeIdx !== -1) {
        const inner = normalized.slice(i + 1, closeIdx);
        const options = inner.includes('/') ? ['', ...inner.split('/')] : ['', inner];
        results = combineVariants(results, options);
        i = closeIdx + 1;
        continue;
      }
    }

    results = results.map((prefix) => prefix + (ch ?? ''));
    i++;
  }

  const unique: string[] = [];
  const seen = new Set<string>();
  for (const item of results) {
    const cleaned = normalizeNfc(item);
    if (cleaned.length > 0 && !seen.has(cleaned)) {
      seen.add(cleaned);
      unique.push(cleaned);
    }
  }
  return unique;
}

function combineVariants(prefixes: string[], suffixes: string[]): string[] {
  const next: string[] = [];
  for (const prefix of prefixes) {
    for (const suffix of suffixes) {
      next.push(prefix + suffix);
      if (next.length >= MAX_EXPANDED_VARIANTS) {
        return next;
      }
    }
  }
  return next;
}

export const CrdsRawCardSchema = z.object({
  term: z.string().min(1).optional(),
  front: z.string().min(1).optional(),
  translations: z.array(z.string().min(1)).optional(),
  translation: z.string().min(1).optional(),
  back: z.string().min(1).optional(),
  tags: z.array(z.string().min(1)).default([]),
  pos: z.string().optional(),
  cefr: z.string().optional(),
});

export const CrdsRawDeckSchema = z.object({
  title: z.string().min(1).optional(),
  name: z.string().min(1).optional(),
  description: z.string().optional(),
  language: z.string().min(2).max(32).optional(),
  lang: z.string().min(2).max(32).optional(),
  cards: z.array(CrdsRawCardSchema).optional(),
  entries: z.array(CrdsRawCardSchema).optional(),
});

export type CrdsRawDeck = z.infer<typeof CrdsRawDeckSchema>;

export type MappedCrdsDeck = {
  deck: CreateDeckInput;
  cards: CreateDeckCardInput[];
  expandedVariantsCount: number;
};

/**
 * Converts a parsed `crds` YAML deck object into Qrim deck and card creation payloads,
 * expanding `mang[er/ez]` and `petit(e)` variant syntax into `acceptedAnswers`.
 */
export function mapCrdsDeckToCreateInputs(
  raw: CrdsRawDeck,
  overrides?: { title?: string; languageCode?: string; isPublic?: boolean },
): MappedCrdsDeck {
  const rawCards = raw.cards ?? raw.entries ?? [];
  const languageCode = overrides?.languageCode ?? raw.language ?? raw.lang ?? 'fr';
  const title = overrides?.title ?? raw.title ?? raw.name ?? 'Imported crds Deck';

  let expandedVariantsCount = 0;
  const cards: CreateDeckCardInput[] = [];

  for (let idx = 0; idx < rawCards.length; idx++) {
    const entry = rawCards[idx];
    if (!entry) {
      continue;
    }
    const rawTerm = entry.term ?? entry.front;
    if (!rawTerm) {
      throw new Error(`Card at index ${idx} is missing "term" or "front"`);
    }

    const expandedTerm = expandVariants(rawTerm);
    const front = expandedTerm[0] ?? normalizeNfc(rawTerm);
    expandedVariantsCount += expandedTerm.length;

    const rawBackList = entry.translations
      ? entry.translations
      : entry.translation
        ? [entry.translation]
        : entry.back
          ? [entry.back]
          : [];

    if (rawBackList.length === 0) {
      throw new Error(`Card "${front}" at index ${idx} is missing "translations" or "back"`);
    }

    const expandedBack = rawBackList.flatMap((t) => expandVariants(t));
    const back = expandedBack.join('; ');
    const acceptedAnswers = Array.from(new Set([...expandedTerm, ...expandedBack]));

    cards.push({
      front,
      back,
      acceptedAnswers,
      facets: mapTagsToFacets(entry.tags, entry.pos, entry.cefr),
      position: idx,
      enrollSrs: true,
    });
  }

  return {
    deck: {
      languageCode,
      title,
      description: raw.description ?? '',
      isPublic: overrides?.isPublic ?? false,
    },
    cards,
    expandedVariantsCount,
  };
}
