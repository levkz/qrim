import { describe, expect, test } from 'bun:test';
import { extractBlockIds, isAutoBlockId, isValidBlockId, stripTrailingBlockId } from './block-ids';
import { parseQrimMarkdown } from './index';

describe('isValidBlockId / stripTrailingBlockId', () => {
  test.each([
    ['ab', true],
    ['unit-2-habits', true],
    ['note_manger_1', true],
    ['01-intro', true],
    ['a'.repeat(80), true],
    ['a', false],
    ['a'.repeat(81), false],
    ['-leading-dash', false],
    ['_leading-underscore', false],
    ['UpperCase', false],
    ['has space', false],
    ['has.dot', false],
  ])('validates block ID %s => %s', (candidate, expected) => {
    expect(isValidBlockId(candidate)).toBe(expected);
  });

  test.each([
    {
      input: 'Talking About Habits {#unit-2-habits}',
      expectedText: 'Talking About Habits',
      expectedBlockId: 'unit-2-habits',
      expectedInvalid: null,
    },
    {
      input: '{#only-id}',
      expectedText: '',
      expectedBlockId: 'only-id',
      expectedInvalid: null,
    },
    {
      input: 'Trailing whitespace {#my-id}  ',
      expectedText: 'Trailing whitespace',
      expectedBlockId: 'my-id',
      expectedInvalid: null,
    },
    {
      input: 'Invalid token {#Bad_ID}',
      expectedText: 'Invalid token {#Bad_ID}',
      expectedBlockId: null,
      expectedInvalid: 'Bad_ID',
    },
    {
      input: 'Too short {#a}',
      expectedText: 'Too short {#a}',
      expectedBlockId: null,
      expectedInvalid: 'a',
    },
    {
      input: 'Plain paragraph with {{cloze}} placeholder',
      expectedText: 'Plain paragraph with {{cloze}} placeholder',
      expectedBlockId: null,
      expectedInvalid: null,
    },
  ])(
    'stripTrailingBlockId($input)',
    ({ input, expectedText, expectedBlockId, expectedInvalid }) => {
      expect(stripTrailingBlockId(input)).toEqual({
        text: expectedText,
        blockId: expectedBlockId,
        invalidToken: expectedInvalid,
      });
    },
  );
});

describe('extractBlockIds', () => {
  test('extracts explicit IDs across headings, paragraphs, blockquotes, list items, and directives with auto fallbacks', () => {
    const md = [
      '# Habits {#unit-2-habits}',
      '',
      'Intro paragraph without id.',
      '',
      'Second paragraph {#para-two}',
      '',
      '> Quoted rule {#rule-quote}',
      '',
      '- First item {#item-one}',
      '  - Nested item',
      '- Second item',
      '',
      '::audio{#audio-01 src="media/d02.opus"}',
      '',
      '::audio{src="media/d03.opus"}',
      '',
      ':::exercise{id="ex-cloze-1" type="cloze"}',
      'prompt: "Fill in"',
      'sentence: "Nous {{mangeons}}."',
      ':::',
    ].join('\n');

    const { ast } = parseQrimMarkdown(md);
    const result = extractBlockIds(ast);

    expect(result.diagnostics).toEqual([]);
    expect(result.blocks).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          kind: 'heading',
          blockId: 'unit-2-habits',
          explicit: true,
          text: 'Habits',
        }),
        expect.objectContaining({
          kind: 'paragraph',
          blockId: 'auto-paragraph-1',
          explicit: false,
          text: 'Intro paragraph without id.',
        }),
        expect.objectContaining({
          kind: 'paragraph',
          blockId: 'para-two',
          explicit: true,
          text: 'Second paragraph',
        }),
        expect.objectContaining({
          kind: 'blockquote',
          blockId: 'rule-quote',
          explicit: true,
          text: 'Quoted rule',
        }),
        expect.objectContaining({
          kind: 'list-item',
          blockId: 'item-one',
          explicit: true,
          text: 'First item',
        }),
        expect.objectContaining({
          kind: 'audio',
          blockId: 'audio-01',
          explicit: true,
        }),
        expect.objectContaining({
          kind: 'audio',
          blockId: 'auto-audio-1',
          explicit: false,
        }),
        expect.objectContaining({
          kind: 'exercise',
          blockId: 'ex-cloze-1',
          explicit: true,
        }),
      ]),
    );

    // Ensure exercise YAML body lines were not indexed as fake paragraph/list blocks.
    expect(
      result.blocks.filter((b) => b.kind !== 'exercise' && b.text.includes('Fill in')),
    ).toEqual([]);
    expect(result.blocks.filter((b) => b.kind === 'list-item')).toHaveLength(3);
    expect(isAutoBlockId('auto-paragraph-1')).toBe(true);
    expect(isAutoBlockId('para-two')).toBe(false);
  });

  test('does not strip {#not-an-id} inside inline code spans', () => {
    const md = 'Literal token `{#not-an-id}`';
    const { ast } = parseQrimMarkdown(md);
    const result = extractBlockIds(ast);

    expect(result.diagnostics).toEqual([]);
    expect(result.explicitIds.size).toBe(0);
    expect(result.blocks).toHaveLength(1);
    expect(result.blocks[0]?.blockId).toBe('auto-paragraph-1');
  });

  test('reports duplicate explicit block IDs across block types and invalid IDs', () => {
    const md = [
      '# Intro {#shared-id}',
      '',
      'Paragraph reusing id {#shared-id}',
      '',
      'Bad anchor {#UPPER}',
      '',
      '::audio{#shared-id src="media/a.opus"}',
    ].join('\n');

    const { ast } = parseQrimMarkdown(md);
    const result = extractBlockIds(ast);

    expect(result.diagnostics).toEqual([
      expect.objectContaining({
        code: 'duplicate_block_id',
        severity: 'error',
        line: 3,
        blockId: 'shared-id',
      }),
      expect.objectContaining({
        code: 'invalid_block_id',
        severity: 'error',
        line: 5,
        blockId: 'UPPER',
      }),
      expect.objectContaining({
        code: 'duplicate_block_id',
        severity: 'error',
        line: 7,
        blockId: 'shared-id',
      }),
    ]);

    // Assigned IDs remain unique despite collisions.
    const assigned = result.blocks.map((b) => b.blockId);
    expect(new Set(assigned).size).toBe(assigned.length);
  });
});
