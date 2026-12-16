import { describe, expect, test } from 'bun:test';
import { parseQrimMarkdown } from './index';

describe('parseQrimMarkdown', () => {
  const frenchLesson = [
    '# Le passé composé',
    '',
    'Revise :theory[le passé composé]{ref="grammar:fr/passe-compose"} before practicing.',
    '',
    '::audio{src="/audio/fr/bonjour.mp3" speaker="claire"}',
    '',
    'Key vocabulary: :word[bonjour]{sense="fr/bonjour#1"} and :word[merci]{sense="fr/merci#1"}.',
    '',
    ':::exercise{id="ex-passe-1" type="cloze"}',
    'Hier, nous avons :word[mangé]{sense="fr/manger#1"} ensemble.',
    ':::',
  ].join('\n');

  test('extracts theory, audio, word, and exercise directives from a French lesson', () => {
    const doc = parseQrimMarkdown(frenchLesson);

    expect(doc.ast.type).toBe('root');

    expect(doc.theoryRefs).toEqual([
      {
        kind: 'textDirective',
        name: 'theory',
        label: 'le passé composé',
        attributes: { ref: 'grammar:fr/passe-compose' },
      },
    ]);

    expect(doc.audioBlocks).toEqual([
      {
        kind: 'leafDirective',
        name: 'audio',
        label: '',
        attributes: { src: '/audio/fr/bonjour.mp3', speaker: 'claire' },
      },
    ]);

    expect(doc.wordRefs).toEqual([
      {
        kind: 'textDirective',
        name: 'word',
        label: 'bonjour',
        attributes: { sense: 'fr/bonjour#1' },
      },
      {
        kind: 'textDirective',
        name: 'word',
        label: 'merci',
        attributes: { sense: 'fr/merci#1' },
      },
      {
        kind: 'textDirective',
        name: 'word',
        label: 'mangé',
        attributes: { sense: 'fr/manger#1' },
      },
    ]);

    expect(doc.exercises).toEqual([
      {
        kind: 'containerDirective',
        name: 'exercise',
        label: 'Hier, nous avons mangé ensemble.',
        attributes: { id: 'ex-passe-1', type: 'cloze' },
      },
    ]);
  });

  test('returns empty directive arrays for plain Markdown without directives', () => {
    const doc = parseQrimMarkdown('Simple **GFM** paragraph.');

    expect(doc.ast.type).toBe('root');
    expect(doc.wordRefs).toEqual([]);
    expect(doc.theoryRefs).toEqual([]);
    expect(doc.audioBlocks).toEqual([]);
    expect(doc.exercises).toEqual([]);
  });
});
