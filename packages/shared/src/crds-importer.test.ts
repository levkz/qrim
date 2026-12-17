import { describe, expect, test } from 'bun:test';
import {
  expandVariants,
  isKnownTopicFacet,
  mapCrdsDeckToCreateInputs,
  matchesSmartTag,
  parseSmartTagQuery,
} from './index';

describe('expandVariants', () => {
  test.each([
    ['mang[er/ez/e/ons/ent]', ['manger', 'mangez', 'mange', 'mangons', 'mangent']],
    ['mang[er/ez/e/eons/ent]', ['manger', 'mangez', 'mange', 'mangeons', 'mangent']],
    ['petit(e)', ['petit', 'petite']],
    ['(un )chat(te)', ['chat', 'chatte', 'un chat', 'un chatte']],
    ['e\u0301tudi[er/e\u0301]', ['étudier', 'étudié']],
    ['bonjour', ['bonjour']],
    ['', []],
  ])('expandVariants(%s)', (pattern, expected) => {
    expect(expandVariants(pattern)).toEqual(expected);
  });
});

describe('mapCrdsDeckToCreateInputs', () => {
  test('maps crds deck entries, expands variants, and classifies typed facets', () => {
    const mapped = mapCrdsDeckToCreateInputs({
      title: 'French A1 Verbs',
      language: 'fr',
      cards: [
        {
          term: 'mang[er/ez]',
          translations: ['to eat', 'eat'],
          tags: ['pos:verb', 'cefr:A1', 'topic:food/meals', 'grammar:fr/present', 'irregular'],
        },
        {
          front: 'petit(e)',
          back: 'small',
          tags: ['adjective', 'A1'],
        },
      ],
    });

    expect(mapped.deck.title).toBe('French A1 Verbs');
    expect(mapped.deck.languageCode).toBe('fr');
    expect(mapped.expandedVariantsCount).toBe(4);
    expect(mapped.cards).toHaveLength(2);

    expect(mapped.cards[0]?.front).toBe('manger');
    expect(mapped.cards[0]?.acceptedAnswers).toEqual(['manger', 'mangez', 'to eat', 'eat']);
    expect(mapped.cards[0]?.facets).toEqual({
      pos: 'verb',
      cefr: 'A1',
      topics: ['topic:food/meals'],
      grammar: ['grammar:fr/present'],
      userTags: ['user:irregular'],
    });

    expect(mapped.cards[1]?.acceptedAnswers).toEqual(['petit', 'petite', 'small']);
    expect(mapped.cards[1]?.facets.pos).toBe('adjective');
    expect(mapped.cards[1]?.facets.cefr).toBe('A1');
  });
});

describe('SmartTag query parser & facet matching', () => {
  test('parses boolean expressions and matches card facets', () => {
    const ast = parseSmartTagQuery('(pos:verb AND cefr:A2) NOT user:mastered');

    expect(
      matchesSmartTag(ast, {
        pos: 'verb',
        cefr: 'A2',
        topics: ['topic:food'],
        grammar: [],
        userTags: [],
      }),
    ).toBe(true);

    expect(
      matchesSmartTag(ast, {
        pos: 'verb',
        cefr: 'A2',
        topics: [],
        grammar: [],
        userTags: ['user:mastered'],
      }),
    ).toBe(false);

    expect(
      matchesSmartTag(parseSmartTagQuery('topic:food'), {
        topics: ['topic:food/fruit'],
        grammar: [],
        userTags: [],
      }),
    ).toBe(true);
  });

  test('validates core and per-language topic extensions', () => {
    expect(isKnownTopicFacet('topic:food/fruit')).toBe(true);
    expect(isKnownTopicFacet('topic:fr/gastronomy', 'fr-FR')).toBe(true);
    expect(isKnownTopicFacet('topic:fr/gastronomy', 'es')).toBe(false);
  });
});
