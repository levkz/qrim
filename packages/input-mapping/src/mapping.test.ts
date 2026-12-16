import { describe, expect, test } from 'bun:test';
import {
  BUILTIN_MAPPINGS,
  type InputMappingRules,
  createMapping,
  resolveMappings,
} from './mapping';

describe('Mapping', () => {
  const frenchRules: InputMappingRules = BUILTIN_MAPPINGS.fr ?? {};
  const french = createMapping(frenchRules);

  test.each([
    { input: 'cafe/', expected: 'café' },
    { input: 'cre`', expected: 'crè' },
    { input: 'fe^', expected: 'fê' },
    { input: 'Noe"', expected: 'Noë' },
    { input: 'a`', expected: 'à' },
    { input: 'a^', expected: 'â' },
    { input: 'c,', expected: 'ç' },
    { input: 'ou`', expected: 'où' },
    { input: 'du^', expected: 'dû' },
    { input: 'ho^', expected: 'hô' },
    { input: 'i^', expected: 'î' },
    { input: 'nai"', expected: 'naï' },
    { input: 'co/', expected: 'cœ' },
    { input: 'ae/', expected: 'æ' },
    { input: 'E/', expected: 'É' },
    { input: 'E`', expected: 'È' },
    { input: 'C,', expected: 'Ç' },
    { input: 'AE/', expected: 'Æ' },
    { input: 'cafe/ ', expected: 'cafe/ ' },
    { input: 'bonjour', expected: 'bonjour' },
    { input: '', expected: '' },
  ])('apply($input) -> $expected', ({ input, expected }) => {
    expect(french.apply(input)).toBe(expected);
  });

  test('apply performs single-pass replacement without chaining output', () => {
    const chaining = createMapping({ a: 'e/', 'e/': 'é' });
    expect(chaining.apply('a')).toBe('e/');
  });

  test.each([
    {
      name: 'mid-string replacement',
      input: 'cafe/ au lait',
      cursor: 5,
      expected: { text: 'café au lait', cursor: 4 },
    },
    {
      name: 'does not re-scan earlier triggers',
      input: 'e/ et cafe/',
      cursor: 11,
      expected: { text: 'e/ et café', cursor: 10 },
    },
    {
      name: 'clamps negative cursor to 0',
      input: 'e/',
      cursor: -3,
      expected: { text: 'e/', cursor: 0 },
    },
    {
      name: 'clamps cursor beyond string length',
      input: 'cafe/',
      cursor: 99,
      expected: { text: 'café', cursor: 4 },
    },
    {
      name: 'counts Unicode codepoints across surrogate pairs',
      input: '😀e/ fin',
      cursor: 3,
      expected: { text: '😀é fin', cursor: 2 },
    },
  ])('applyAt: $name', ({ input, cursor, expected }) => {
    expect(french.applyAt(input, cursor)).toEqual(expected);
  });

  test.each([
    { input: 'e/', expected: 'é' },
    { input: 'e//', expected: 'ê' },
    { input: 'xe//', expected: 'xê' },
    { input: 'ae/', expected: 'æ' },
  ])('longest-match precedence for $input -> $expected', ({ input, expected }) => {
    const mapping = createMapping({
      'e/': 'é',
      'e//': 'ê',
      'ae/': 'æ',
    });
    expect(mapping.apply(input)).toBe(expected);
  });

  test('resolveMappings applies later layers over earlier layers', () => {
    const resolved = resolveMappings(
      { 'e/': 'é', 'a`': 'à', 'c,': 'ç' },
      undefined,
      { 'e/': 'è', 'o/': 'œ' },
      { 'a`': '' },
    );

    expect(resolved.apply('e/')).toBe('è');
    expect(resolved.apply('c,')).toBe('ç');
    expect(resolved.apply('o/')).toBe('œ');
    expect(resolved.apply('a`')).toBe('a`');
  });

  test('filters empty keys, empty values, and self-identity pairs and sorts longest-first', () => {
    const mapping = createMapping({
      '': 'x',
      'a/': '',
      same: 'same',
      'e/': 'é',
      'e//': 'ê',
      '😀/': '😄',
    });

    expect(mapping.pairs()).toEqual([
      ['e//', 'ê'],
      ['e/', 'é'],
      ['😀/', '😄'],
    ]);
  });
});
