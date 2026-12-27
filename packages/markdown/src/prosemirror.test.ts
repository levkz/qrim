import { describe, expect, test } from 'bun:test';
import {
  type ProseMirrorNodeJson,
  markdownToProseMirrorDoc,
  proseMirrorDocToMarkdown,
} from './prosemirror';

const FULL_LESSON_MD = `# Talking About Habits {#unit-2-habits}

In French, regular **-er** verbs follow a *predictable* pattern with \`-ons\` and [reference notes](https://example.com/fr) in the :theory[present tense]{ref="theory/present-tense"}.

Plain paragraph without an explicit anchor.

> Always keep the **e** in *nous mangeons* {#quote-manger}

- First bullet with :word[manger]{sense="fr-manger-1"} {#bullet-1}
  - Nested sub-item
- Second bullet

1. Step one
2. Step two

\`\`\`ts
const verb = 'manger';
\`\`\`

| Subject | Form |
| :--- | ---: |
| nous | mangeons |
| vous | mangez |

::audio{#audio-02 src="media/audio/dialogue-02.opus" transcript="transcripts/d02.vtt" speaker="claire"}

:::exercise{id="ex-u2-cloze-1" type="cloze" theory="theory/present-tense" skill="productive_typed"}
prompt: "Complete with the correct form of *manger*:"
sentence: "Nous {{mangeons}} du pain chaque matin."
hints:
  - "Check the consonant before -ons to keep the soft /ʒ/ sound."
:::
`;

describe('markdownToProseMirrorDoc & proseMirrorDocToMarkdown', () => {
  test('parses rich Qrim Extended Markdown into pure ProseMirror JSON with validated exercises and block IDs', () => {
    const result = markdownToProseMirrorDoc(FULL_LESSON_MD);

    expect(result.diagnostics).toEqual([]);
    expect(result.doc.type).toBe('doc');
    expect(result.exercises).toHaveLength(1);
    expect(result.exercises[0]).toEqual({
      id: 'ex-u2-cloze-1',
      type: 'cloze',
      theoryRef: 'theory/present-tense',
      skill: 'productive_typed',
      prompt: 'Complete with the correct form of *manger*:',
      sentence: 'Nous {{mangeons}} du pain chaque matin.',
      acceptedAnswers: [],
      hints: ['Check the consonant before -ons to keep the soft /ʒ/ sound.'],
    });

    const content = result.doc.content ?? [];
    expect(content.map((node) => node.type)).toEqual([
      'heading',
      'paragraph',
      'paragraph',
      'blockquote',
      'bulletList',
      'orderedList',
      'codeBlock',
      'table',
      'audioBlock',
      'exerciseBlock',
    ]);

    expect(content[0]?.attrs).toEqual({ level: 1, blockId: 'unit-2-habits' });
    expect(content[2]?.attrs).toEqual({ blockId: 'auto-paragraph-2' });
    expect(content[3]?.attrs).toEqual({ blockId: 'quote-manger' });
    expect(content[4]?.content?.[0]?.attrs).toEqual({ blockId: 'bullet-1' });
    expect(content[6]?.attrs).toEqual({ language: 'ts', blockId: 'auto-code-block-1' });
    expect(content[8]).toEqual({
      type: 'audioBlock',
      attrs: {
        blockId: 'audio-02',
        src: 'media/audio/dialogue-02.opus',
        transcript: 'transcripts/d02.vtt',
        speaker: 'claire',
      },
    });
    expect(content[9]?.attrs).toMatchObject({
      blockId: 'ex-u2-cloze-1',
      valid: true,
    });

    // Verify inline marks and inline directives exist inside paragraph 1.
    const p1 = content[1]?.content ?? [];
    expect(p1).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ type: 'text', text: '-er', marks: [{ type: 'bold' }] }),
        expect.objectContaining({ type: 'text', text: 'predictable', marks: [{ type: 'italic' }] }),
        expect.objectContaining({ type: 'text', text: '-ons', marks: [{ type: 'code' }] }),
        expect.objectContaining({
          type: 'text',
          text: 'reference notes',
          marks: [{ type: 'link', attrs: { href: 'https://example.com/fr' } }],
        }),
        expect.objectContaining({
          type: 'theoryRef',
          attrs: { label: 'present tense', ref: 'theory/present-tense' },
        }),
      ]),
    );

    // Verify table header & body cells.
    const tableRows = content[7]?.content ?? [];
    expect(tableRows).toHaveLength(3);
    expect(tableRows[0]?.content?.[0]?.type).toBe('tableHeader');
    expect(tableRows[1]?.content?.[0]?.type).toBe('tableCell');
  });

  test('round-trips md -> ProseMirror JSON -> md -> ProseMirror JSON losslessly', () => {
    const first = markdownToProseMirrorDoc(FULL_LESSON_MD);
    const serialized = proseMirrorDocToMarkdown(first.doc);
    const second = markdownToProseMirrorDoc(serialized);

    expect(second.diagnostics).toEqual([]);
    expect(second.doc).toEqual(first.doc);
    expect(second.exercises).toEqual(first.exercises);

    // Plain auto-assigned IDs are not emitted into Markdown.
    expect(serialized).not.toContain('{#auto-');
    // Explicit anchors and directives stay intact.
    expect(serialized).toContain('# Talking About Habits {#unit-2-habits}');
    expect(serialized).toContain('{#quote-manger}');
    expect(serialized).toContain('{#bullet-1}');
    expect(serialized).toContain(':word[manger]{sense="fr-manger-1"}');
    expect(serialized).toContain(':theory[present tense]{ref="theory/present-tense"}');
    expect(serialized).toContain('::audio{id="audio-02"');
    expect(serialized).toContain(':::exercise{id="ex-u2-cloze-1"');
  });

  test('serializes programmatically authored ProseMirror exercise nodes without rawBody', () => {
    const doc: ProseMirrorNodeJson = {
      type: 'doc',
      content: [
        {
          type: 'heading',
          attrs: { level: 2, blockId: 'drill-heading' },
          content: [{ type: 'text', text: 'Practice' }],
        },
        {
          type: 'exerciseBlock',
          attrs: {
            blockId: 'ex-prog-1',
            valid: true,
            spec: {
              id: 'ex-prog-1',
              type: 'typed',
              prompt: 'Translate: hello',
              expectedAnswer: 'bonjour',
              acceptedAnswers: ['salut'],
              accentMode: 'approximate',
              hints: ['Common daytime greeting'],
            },
          },
        },
      ],
    };

    const md = proseMirrorDocToMarkdown(doc);
    const reparsed = markdownToProseMirrorDoc(md);

    expect(reparsed.diagnostics).toEqual([]);
    expect(reparsed.exercises).toEqual([
      {
        id: 'ex-prog-1',
        type: 'typed',
        prompt: 'Translate: hello',
        expectedAnswer: 'bonjour',
        acceptedAnswers: ['salut'],
        accentMode: 'approximate',
        hints: ['Common daytime greeting'],
      },
    ]);
  });

  test('emits typed diagnostics with line/block context for invalid :::exercise payloads while preserving rawBody', () => {
    const md = [
      '# Lesson {#les-1}',
      '',
      ':::exercise{id="ex-broken" type="cloze"}',
      'prompt: "Missing blank placeholder"',
      'sentence: "Nous mangeons."',
      ':::',
    ].join('\n');

    const parsed = markdownToProseMirrorDoc(md);

    expect(parsed.exercises).toEqual([]);
    expect(parsed.diagnostics).toEqual([
      expect.objectContaining({
        code: 'exercise_schema_error',
        path: 'sentence',
        line: 5,
        blockId: 'ex-broken',
      }),
    ]);

    const exerciseNode = parsed.doc.content?.[1];
    expect(exerciseNode?.type).toBe('exerciseBlock');
    expect(exerciseNode?.attrs?.valid).toBe(false);
    expect(exerciseNode?.attrs?.spec).toBeNull();
    expect(exerciseNode?.attrs?.rawBody).toBe(
      'prompt: "Missing blank placeholder"\nsentence: "Nous mangeons."',
    );
    expect(proseMirrorDocToMarkdown(parsed.doc)).toBe(`${md}\n`);
  });

  test('merges adjacent nested marks cleanly when serializing back to Markdown', () => {
    const doc: ProseMirrorNodeJson = {
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          attrs: { blockId: 'auto-paragraph-1' },
          content: [
            { type: 'text', text: 'hello ', marks: [{ type: 'bold' }] },
            { type: 'text', text: 'world', marks: [{ type: 'bold' }, { type: 'italic' }] },
          ],
        },
      ],
    };

    const md = proseMirrorDocToMarkdown(doc);
    const reparsed = markdownToProseMirrorDoc(md);

    expect(reparsed.diagnostics).toEqual([]);
    expect(reparsed.doc).toEqual(doc);
  });
});
