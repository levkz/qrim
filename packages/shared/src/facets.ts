import { z } from 'zod';
import { CefrLevelSchema, PartOfSpeechSchema } from './lexicon';

/** Hierarchical core topic taxonomy shared across all languages. */
export const CORE_TOPIC_TAXONOMY: ReadonlySet<string> = new Set([
  'topic:daily-life',
  'topic:daily-life/routines',
  'topic:daily-life/shopping',
  'topic:emotions',
  'topic:food',
  'topic:food/drink',
  'topic:food/fruit',
  'topic:food/meals',
  'topic:health',
  'topic:home',
  'topic:nature',
  'topic:society',
  'topic:time',
  'topic:travel',
  'topic:travel/directions',
  'topic:travel/transport',
  'topic:work',
]);

/** Per-language cultural/domain topic extensions (keyed by BCP-47 base code). */
export const LANGUAGE_TOPIC_EXTENSIONS: Readonly<Record<string, ReadonlySet<string>>> = {
  fr: new Set(['topic:fr/gastronomy', 'topic:fr/politeness', 'topic:fr/cinema']),
  es: new Set(['topic:es/gastronomy', 'topic:es/festivals']),
  ja: new Set(['topic:ja/keigo', 'topic:ja/seasons']),
};

export const TopicFacetSchema = z
  .string()
  .regex(
    /^topic:[a-z0-9-]+(?:\/[a-z0-9-]+)*$/,
    'Topic must use topic:<domain>[/<subtopic>] format',
  );

export const GrammarFacetSchema = z
  .string()
  .regex(
    /^grammar:[a-z0-9-]+(?:\/[a-z0-9-]+)*$/,
    'Grammar facet must use grammar:<lang>/<node> format',
  );

export const UserTagSchema = z
  .string()
  .regex(/^user:[a-z0-9_-]+$/, 'User tag must use user:<tag> format');

/**
 * Schema-validated linguistic facets on a deck card.
 * Replaces freeform tag sprawl with structured attributes and namespaced facets.
 */
export const CardFacetsSchema = z.object({
  pos: PartOfSpeechSchema.optional(),
  cefr: CefrLevelSchema.optional(),
  topics: z.array(TopicFacetSchema).default([]),
  grammar: z.array(GrammarFacetSchema).default([]),
  userTags: z.array(UserTagSchema).default([]),
});

export type CardFacets = z.infer<typeof CardFacetsSchema>;

export const FacetAggregateSchema = z.object({
  facetKey: z.string(),
  facetValue: z.string(),
  cardCount: z.number().int().nonnegative(),
});

export type FacetAggregate = z.infer<typeof FacetAggregateSchema>;

/** Validates whether a `topic:*` facet belongs to the core hierarchy or language extension. */
export function isKnownTopicFacet(topic: string, bcp47Code?: string): boolean {
  if (CORE_TOPIC_TAXONOMY.has(topic)) {
    return true;
  }
  if (bcp47Code) {
    const base = bcp47Code.split('-')[0]?.toLowerCase() ?? '';
    const ext = LANGUAGE_TOPIC_EXTENSIONS[base];
    if (ext?.has(topic)) {
      return true;
    }
  }
  return false;
}

/** Formats structured `CardFacets` into round-trippable tag strings. */
export function formatFacetsToTags(facets: CardFacets): string[] {
  const tags: string[] = [];
  if (facets.pos) {
    tags.push(`pos:${facets.pos}`);
  }
  if (facets.cefr) {
    tags.push(`cefr:${facets.cefr}`);
  }
  for (const topic of facets.topics) {
    tags.push(topic);
  }
  for (const grammar of facets.grammar) {
    tags.push(grammar);
  }
  for (const tag of facets.userTags) {
    tags.push(tag);
  }
  return tags;
}

/**
 * Classifies raw tag strings, optional part-of-speech, and CEFR level into structured `CardFacets`.
 * Recognizes `pos:*`, `cefr:*`, `topic:*`, `grammar:*`, bare POS/CEFR, and maps others to `user:<tag>`.
 */
export function mapTagsToFacets(
  tags: readonly string[],
  rawPos?: string,
  rawCefr?: string,
): CardFacets {
  const facets: CardFacets = {
    topics: [],
    grammar: [],
    userTags: [],
  };

  if (rawPos) {
    const parsedPos = PartOfSpeechSchema.safeParse(rawPos.toLowerCase());
    if (parsedPos.success) {
      facets.pos = parsedPos.data;
    }
  }
  if (rawCefr) {
    const parsedCefr = CefrLevelSchema.safeParse(rawCefr.toUpperCase());
    if (parsedCefr.success) {
      facets.cefr = parsedCefr.data;
    }
  }

  for (const rawTag of tags) {
    const tag = rawTag.trim();
    if (tag.length === 0) {
      continue;
    }
    const lower = tag.toLowerCase();

    if (lower.startsWith('pos:')) {
      const parsedPos = PartOfSpeechSchema.safeParse(lower.slice(4));
      if (parsedPos.success) {
        facets.pos = parsedPos.data;
      }
      continue;
    }
    if (lower.startsWith('cefr:')) {
      const parsedCefr = CefrLevelSchema.safeParse(lower.slice(5).toUpperCase());
      if (parsedCefr.success) {
        facets.cefr = parsedCefr.data;
      }
      continue;
    }
    if (/^topic:[a-z0-9-]+(?:\/[a-z0-9-]+)*$/.test(lower)) {
      facets.topics.push(lower);
      continue;
    }
    if (/^grammar:[a-z0-9-]+(?:\/[a-z0-9-]+)*$/.test(lower)) {
      facets.grammar.push(lower);
      continue;
    }

    const posMatch = PartOfSpeechSchema.safeParse(lower);
    if (posMatch.success && !facets.pos) {
      facets.pos = posMatch.data;
      continue;
    }
    const cefrMatch = CefrLevelSchema.safeParse(tag.toUpperCase());
    if (cefrMatch.success && !facets.cefr) {
      facets.cefr = cefrMatch.data;
      continue;
    }

    const sanitized = lower.replace(/^user:/, '').replace(/[^a-z0-9_-]/g, '-');
    if (sanitized.length > 0) {
      facets.userTags.push(`user:${sanitized}`);
    }
  }

  return facets;
}

/** Extract flat `(facetKey, facetValue)` pairs from a card's structured facets. */
export function flattenCardFacets(facets: CardFacets): Array<{ key: string; value: string }> {
  const pairs: Array<{ key: string; value: string }> = [];
  if (facets.pos) {
    pairs.push({ key: 'pos', value: facets.pos });
  }
  if (facets.cefr) {
    pairs.push({ key: 'cefr', value: facets.cefr });
  }
  for (const topic of new Set(facets.topics)) {
    pairs.push({ key: 'topic', value: topic });
  }
  for (const grammar of new Set(facets.grammar)) {
    pairs.push({ key: 'grammar', value: grammar });
  }
  for (const tag of new Set(facets.userTags)) {
    pairs.push({ key: 'user', value: tag });
  }
  return pairs;
}

export type SmartTagAst =
  | { type: 'term'; facet: string }
  | { type: 'not'; operand: SmartTagAst }
  | { type: 'and'; left: SmartTagAst; right: SmartTagAst }
  | { type: 'or'; left: SmartTagAst; right: SmartTagAst };

export const SmartTagAstSchema: z.ZodType<SmartTagAst> = z.lazy(() =>
  z.discriminatedUnion('type', [
    z.object({ type: z.literal('term'), facet: z.string().min(1) }),
    z.object({ type: z.literal('not'), operand: SmartTagAstSchema }),
    z.object({ type: z.literal('and'), left: SmartTagAstSchema, right: SmartTagAstSchema }),
    z.object({ type: z.literal('or'), left: SmartTagAstSchema, right: SmartTagAstSchema }),
  ]),
);

type Token =
  | { kind: 'lparen' }
  | { kind: 'rparen' }
  | { kind: 'and' }
  | { kind: 'or' }
  | { kind: 'not' }
  | { kind: 'term'; value: string };

function tokenizeSmartTagQuery(input: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;

  while (i < input.length) {
    const ch = input[i];
    if (ch === undefined || /\s/.test(ch)) {
      i++;
      continue;
    }
    if (ch === '(') {
      tokens.push({ kind: 'lparen' });
      i++;
      continue;
    }
    if (ch === ')') {
      tokens.push({ kind: 'rparen' });
      i++;
      continue;
    }

    let end = i;
    while (end < input.length) {
      const next = input[end];
      if (next === undefined || /\s|\(|\)/.test(next)) {
        break;
      }
      end++;
    }
    const word = input.slice(i, end);
    const upper = word.toUpperCase();
    if (upper === 'AND') {
      tokens.push({ kind: 'and' });
    } else if (upper === 'OR') {
      tokens.push({ kind: 'or' });
    } else if (upper === 'NOT') {
      tokens.push({ kind: 'not' });
    } else {
      tokens.push({ kind: 'term', value: word });
    }
    i = end;
  }

  return tokens;
}

const TERM_PATTERN = /^[a-z]+:[a-zA-Z0-9_/-]+$/;

/**
 * Parse a boolean smart-tag query expression such as
 * `(pos:verb AND cefr:A2) NOT user:mastered` into a validated AST.
 */
export function parseSmartTagQuery(query: string): SmartTagAst {
  const tokens = tokenizeSmartTagQuery(query);
  if (tokens.length === 0) {
    throw new Error('Smart tag query cannot be empty');
  }

  let pos = 0;

  function peek(): Token | undefined {
    return tokens[pos];
  }

  function consume(): Token {
    const tok = tokens[pos];
    if (!tok) {
      throw new Error('Unexpected end of smart tag query');
    }
    pos++;
    return tok;
  }

  function parseOr(): SmartTagAst {
    let left = parseAnd();
    while (peek()?.kind === 'or') {
      consume();
      const right = parseAnd();
      left = { type: 'or', left, right };
    }
    return left;
  }

  function parseAnd(): SmartTagAst {
    let left = parseNot();
    while (true) {
      const next = peek();
      if (next?.kind === 'and') {
        consume();
        const right = parseNot();
        left = { type: 'and', left, right };
      } else if (next?.kind === 'not' || next?.kind === 'term' || next?.kind === 'lparen') {
        // Implicit AND between adjacent terms (e.g., `pos:verb NOT user:mastered`)
        const right = parseNot();
        left = { type: 'and', left, right };
      } else {
        break;
      }
    }
    return left;
  }

  function parseNot(): SmartTagAst {
    if (peek()?.kind === 'not') {
      consume();
      return { type: 'not', operand: parseNot() };
    }
    return parsePrimary();
  }

  function parsePrimary(): SmartTagAst {
    const tok = peek();
    if (!tok) {
      throw new Error('Unexpected end of smart tag query');
    }
    if (tok.kind === 'lparen') {
      consume();
      const inner = parseOr();
      const closing = peek();
      if (closing?.kind !== 'rparen') {
        throw new Error('Expected closing parenthesis in smart tag query');
      }
      consume();
      return inner;
    }
    if (tok.kind === 'term') {
      consume();
      if (!TERM_PATTERN.test(tok.value)) {
        throw new Error(`Invalid facet term "${tok.value}" (expected key:value)`);
      }
      return { type: 'term', facet: tok.value };
    }
    throw new Error(`Unexpected token "${tok.kind}" in smart tag query`);
  }

  const ast = parseOr();
  if (pos < tokens.length) {
    throw new Error('Unexpected trailing token in smart tag query');
  }
  return ast;
}

/** Evaluate a parsed smart-tag AST against a card's structured facets. */
export function matchesSmartTag(ast: SmartTagAst, facets: CardFacets): boolean {
  switch (ast.type) {
    case 'not':
      return !matchesSmartTag(ast.operand, facets);
    case 'and':
      return matchesSmartTag(ast.left, facets) && matchesSmartTag(ast.right, facets);
    case 'or':
      return matchesSmartTag(ast.left, facets) || matchesSmartTag(ast.right, facets);
    case 'term': {
      const term = ast.facet;
      if (term.startsWith('pos:')) {
        return facets.pos === term.slice(4);
      }
      if (term.startsWith('cefr:')) {
        return facets.cefr === term.slice(5);
      }
      if (term.startsWith('topic:')) {
        return facets.topics.some((t) => t === term || t.startsWith(`${term}/`));
      }
      if (term.startsWith('grammar:')) {
        return facets.grammar.includes(term);
      }
      if (term.startsWith('user:')) {
        return facets.userTags.includes(term);
      }
      return false;
    }
  }
}
