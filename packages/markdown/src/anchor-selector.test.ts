import { describe, expect, test } from 'bun:test';
import { type AnnotationAnchorInput, resolveAnnotationAnchor } from './anchor-selector';

const SAMPLE_DOC = [
  '# Present Tense: -ger Verbs {#intro-heading}',
  '',
  'Verbs ending in -ger add an extra e before -ons to keep the soft g sound. {#rule-ger}',
  '',
  'For example, nous mangeons uses an extra e in the first-person plural. {#example-1}',
  '',
  'For example, nous voyageons also keeps the soft g sound in plural. {#example-2}',
].join('\n');

describe('resolveAnnotationAnchor', () => {
  test.each<{
    name: string;
    markdown: string;
    anchor: AnnotationAnchorInput;
    expected: ReturnType<typeof resolveAnnotationAnchor>;
  }>([
    {
      name: 'matches primary {#block-id} directly',
      markdown: SAMPLE_DOC,
      anchor: {
        blockId: 'rule-ger',
        selector: { exact: 'nous voyageons' },
      },
      expected: {
        resolvedBlockId: 'rule-ger',
        orphaned: false,
        matchedBy: 'block_id',
      },
    },
    {
      name: 'falls back to TextQuoteSelector when {#block-id} shifts or is renamed',
      markdown: SAMPLE_DOC,
      anchor: {
        blockId: 'old-ger-rule-id',
        selector: { exact: 'add an extra e before -ons' },
      },
      expected: {
        resolvedBlockId: 'rule-ger',
        orphaned: false,
        matchedBy: 'text_quote_selector',
      },
    },
    {
      name: 'disambiguates repeated exact text using prefix/suffix',
      markdown: SAMPLE_DOC,
      anchor: {
        blockId: 'missing-id',
        selector: {
          exact: 'For example,',
          suffix: 'nous voyageons also keeps',
        },
      },
      expected: {
        resolvedBlockId: 'example-2',
        orphaned: false,
        matchedBy: 'text_quote_selector',
      },
    },
    {
      name: 'disambiguates repeated exact text using prefix',
      markdown: SAMPLE_DOC,
      anchor: {
        selector: {
          exact: 'keeps the soft g sound',
          prefix: 'nous voyageons also',
        },
      },
      expected: {
        resolvedBlockId: 'example-2',
        orphaned: false,
        matchedBy: 'text_quote_selector',
      },
    },
    {
      name: 'marks note as orphaned when both blockId and TextQuoteSelector are absent',
      markdown: SAMPLE_DOC,
      anchor: {
        blockId: 'removed-block',
        selector: { exact: 'this sentence was deleted in v2' },
      },
      expected: {
        resolvedBlockId: null,
        orphaned: true,
        matchedBy: 'none',
      },
    },
    {
      name: 'marks note as orphaned when anchor has no blockId and empty selector',
      markdown: SAMPLE_DOC,
      anchor: {
        blockId: null,
        selector: null,
      },
      expected: {
        resolvedBlockId: null,
        orphaned: true,
        matchedBy: 'none',
      },
    },
  ])('$name', ({ markdown, anchor, expected }) => {
    expect(resolveAnnotationAnchor(markdown, anchor)).toEqual(expected);
  });
});
