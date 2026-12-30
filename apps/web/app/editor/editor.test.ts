import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  type ProseMirrorNodeJson,
  markdownToProseMirrorDoc,
  proseMirrorDocToMarkdown,
} from '@qrim/markdown';
import { Editor } from '@tiptap/core';
import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { nextTick } from 'vue';
import QrimDocumentRenderer from './QrimDocumentRenderer.vue';
import QrimNoteEditor from './QrimNoteEditor.vue';
import {
  createQrimDocumentExtensions,
  proseMirrorJsonToTipTap,
  tipTapJsonToProseMirror,
} from './extensions';
import { sanitizeUrl } from './types';

const FULL_LESSON_MD = `# Talking About Habits {#unit-2-habits}

In French, regular **-er** verbs follow a *predictable* pattern with \`-ons\` and [reference notes](https://example.com/fr) in the :theory[present tense]{ref="theory/present-tense"}.

Plain paragraph without an explicit anchor.

> Always keep the **e** in *nous mangeons* {#quote-manger}

- First bullet with :word[manger]{sense="fr-manger-1"} {#bullet-1}
  - Nested sub-item
- Second bullet

1. Step one
2. Step two

| Subject | Form |
| :--- | ---: |
| nous | mangeons |
| vous | mangez |

::audio{#audio-02 src="media/audio/dialogue-02.opus" transcript="Bonjour, nous mangeons ensemble." speaker="claire"}

:::exercise{id="ex-u2-cloze-1" type="cloze" theory="theory/present-tense" skill="productive_typed"}
prompt: "Complete with the correct form of *manger*:"
sentence: "Nous {{mangeons}} du pain chaque matin."
hints:
  - "Check the consonant before -ons to keep the soft /ʒ/ sound."
:::
`;

describe('MIT TipTap & package hygiene', () => {
  it('declares zero @tiptap-pro/* dependencies in apps/web/package.json', () => {
    const pkgPath = resolve(import.meta.dirname, '../../package.json');
    const pkg = JSON.parse(readFileSync(pkgPath, 'utf8')) as {
      dependencies?: Record<string, string>;
      devDependencies?: Record<string, string>;
    };
    const allDeps = [
      ...Object.keys(pkg.dependencies ?? {}),
      ...Object.keys(pkg.devDependencies ?? {}),
    ];
    expect(allDeps.some((name) => name.startsWith('@tiptap-pro/'))).toBe(false);
    expect(allDeps).toContain('@tiptap/vue-3');
    expect(allDeps).toContain('@tiptap/starter-kit');
    expect(allDeps).toContain('@qrim/markdown');
  });

  it('rejects dangerous URL schemes while allowing web and relative URLs', () => {
    expect(sanitizeUrl('https://example.com/fr')).toBe('https://example.com/fr');
    expect(sanitizeUrl('http://localhost:8080/audio.opus')).toBe(
      'http://localhost:8080/audio.opus',
    );
    expect(sanitizeUrl('mailto:help@qrim.org')).toBe('mailto:help@qrim.org');
    expect(sanitizeUrl('media/audio/dialogue-02.opus')).toBe('media/audio/dialogue-02.opus');
    expect(sanitizeUrl('/courses/fr-a1')).toBe('/courses/fr-a1');
    expect(sanitizeUrl('javascript:alert(1)')).toBeNull();
    expect(sanitizeUrl('JAVASCRIPT:alert(1)')).toBeNull();
    expect(sanitizeUrl('vbscript:msgbox(1)')).toBeNull();
    expect(sanitizeUrl('data:text/html,<script>alert(1)</script>')).toBeNull();
  });

  it('round-trips full @qrim/markdown ProseMirror JSON through TipTap schema extensions', () => {
    const parsed = markdownToProseMirrorDoc(FULL_LESSON_MD);
    expect(parsed.diagnostics).toEqual([]);

    const tipTapEditor = new Editor({
      content: proseMirrorJsonToTipTap(parsed.doc),
      extensions: createQrimDocumentExtensions(),
    });

    try {
      const roundTrippedPm = tipTapJsonToProseMirror(tipTapEditor.getJSON());
      const serializedMd = proseMirrorDocToMarkdown(roundTrippedPm);
      const reparsed = markdownToProseMirrorDoc(serializedMd);

      expect(reparsed.diagnostics).toEqual([]);
      expect(reparsed.exercises).toEqual(parsed.exercises);
      expect(serializedMd).toContain('# Talking About Habits {#unit-2-habits}');
      expect(serializedMd).toContain('{#quote-manger}');
      expect(serializedMd).toContain('{#bullet-1}');
      expect(serializedMd).toContain(':word[manger]{sense="fr-manger-1"}');
      expect(serializedMd).toContain(':theory[present tense]{ref="theory/present-tense"}');
      expect(serializedMd).toContain('::audio{id="audio-02"');
      expect(serializedMd).toContain(':::exercise{id="ex-u2-cloze-1"');
    } finally {
      tipTapEditor.destroy();
    }
  });
});

describe('QrimDocumentRenderer', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders block anchors, hides all raw directive/YAML syntax, and emits word/theory/gutter events', async () => {
    const parsed = markdownToProseMirrorDoc(FULL_LESSON_MD);
    const scrollIntoView = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoView;

    const wrapper = mount(QrimDocumentRenderer, {
      props: {
        doc: parsed.doc,
        highlightedBlockId: 'unit-2-habits',
        bookmarkedBlockIds: ['quote-manger'],
        languageCode: 'fr',
      },
      attachTo: document.body,
    });

    await flushPromises();

    // Explicit DOM id anchors exist for deep scrolling
    expect(wrapper.find('#unit-2-habits').exists()).toBe(true);
    expect(wrapper.find('#unit-2-habits').attributes('data-highlighted')).toBe('true');
    expect(wrapper.find('#quote-manger').exists()).toBe(true);
    expect(wrapper.find('#bullet-1').exists()).toBe(true);
    expect(wrapper.find('#audio-02').exists()).toBe(true);
    expect(wrapper.find('#ex-u2-cloze-1').exists()).toBe(true);
    expect(scrollIntoView).toHaveBeenCalled();

    // Zero raw developer syntax exposed to learners
    const visibleText = wrapper.text();
    expect(visibleText).not.toContain(':word[');
    expect(visibleText).not.toContain(':theory[');
    expect(visibleText).not.toContain('::audio');
    expect(visibleText).not.toContain(':::exercise');
    expect(visibleText).not.toContain('{#');
    expect(visibleText).not.toContain('{{mangeons}}');
    expect(visibleText).not.toContain('prompt:');
    expect(visibleText).not.toContain('sentence:');
    expect(visibleText).not.toContain('*manger*');

    // Editorial measure & typography
    const article = wrapper.find('[data-qrim-document-renderer]');
    expect(article.classes()).toContain('max-w-2xl');
    expect(article.classes()).toContain('font-reading');
    expect(article.classes()).toContain('leading-relaxed');

    // Tappable :word chip emits selectWord
    const wordBtn = wrapper.find('[data-qrim-word-ref]');
    expect(wordBtn.text()).toBe('manger');
    await wordBtn.trigger('click');
    expect(wrapper.emitted('selectWord')).toEqual([
      [{ label: 'manger', sense: 'fr-manger-1', attributes: {} }],
    ]);

    // Tappable :theory pill emits openTheory
    const theoryBtn = wrapper.find('[data-qrim-theory-ref]');
    expect(theoryBtn.text()).toBe('present tense');
    await theoryBtn.trigger('click');
    expect(wrapper.emitted('openTheory')).toEqual([
      [{ label: 'present tense', ref: 'theory/present-tense', attributes: {} }],
    ]);

    // Touch-friendly gutter actions (min-h-11) emit bookmarkBlock & addNote
    const headingBlock = wrapper.find('#unit-2-habits');
    const bookmarkBtn = headingBlock.find('[data-gutter-bookmark]');
    const noteBtn = headingBlock.find('[data-gutter-note]');
    expect(bookmarkBtn.classes()).toContain('min-h-11');
    expect(noteBtn.classes()).toContain('min-h-11');

    await bookmarkBtn.trigger('click');
    await noteBtn.trigger('click');
    expect(wrapper.emitted('bookmarkBlock')).toEqual([['unit-2-habits']]);
    expect(wrapper.emitted('addNote')).toEqual([['unit-2-habits']]);

    // Audio player renders safe src & collapsible inline transcript
    const audio = wrapper.find('audio');
    expect(audio.attributes('src')).toBe('media/audio/dialogue-02.opus');
    const transcriptBtn = wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Transcript'));
    expect(transcriptBtn).toBeDefined();
    expect(wrapper.text()).not.toContain('Bonjour, nous mangeons ensemble.');
    await transcriptBtn?.trigger('click');
    expect(wrapper.text()).toContain('Bonjour, nous mangeons ensemble.');

    wrapper.unmount();
  });

  it('supports prompt-first feedback, Why? trigger, and hides raw YAML on invalid exercises', async () => {
    const md = [
      ':::exercise{id="ex-cloze-hint" type="cloze" theory="theory/present-tense"}',
      'prompt: "Complete the verb:"',
      'sentence: "Nous {{mangeons}} du pain."',
      'hints:',
      '  - "Keep the e before -ons."',
      ':::',
      '',
      ':::exercise{id="ex-mc-1" type="multiple_choice" theory="theory/articles"}',
      'prompt: "Pick the article:"',
      'options:',
      '  - "le pain"',
      '  - "la pain"',
      'correctIndex: 0',
      'hints:',
      '  - "Pain is masculine."',
      ':::',
      '',
      ':::exercise{id="ex-wb-1" type="word_bank"}',
      'prompt: "Build: we eat bread"',
      'tokens:',
      '  - "pain"',
      '  - "nous"',
      '  - "mangeons"',
      '  - "du"',
      'answer:',
      '  - "nous"',
      '  - "mangeons"',
      '  - "du"',
      '  - "pain"',
      ':::',
      '',
      ':::exercise{id="ex-typed-1" type="typed"}',
      'prompt: "Translate: coffee"',
      'expectedAnswer: "café"',
      'acceptedAnswers:',
      '  - "un café"',
      'accentMode: "approximate"',
      ':::',
      '',
      ':::exercise{id="ex-broken" type="cloze"}',
      'prompt: "Secret broken YAML"',
      'sentence: "Missing blank"',
      ':::',
    ].join('\n');

    const parsed = markdownToProseMirrorDoc(md);
    const wrapper = mount(QrimDocumentRenderer, {
      props: {
        doc: parsed.doc,
        showGutterActions: false,
      },
    });

    // Broken exercise hides raw YAML completely
    expect(wrapper.text()).toContain('This exercise could not be loaded right now.');
    expect(wrapper.text()).not.toContain('Secret broken YAML');
    expect(wrapper.text()).not.toContain('Missing blank');

    // Cloze prompt-first hint flow
    const clozeSection = wrapper.find('[data-exercise-id="ex-cloze-hint"]');
    const clozeInput = clozeSection.find('input');
    await clozeInput.setValue('xyz');
    await clozeSection.find('[data-exercise-check-button]').trigger('click');
    await nextTick();

    expect(clozeSection.find('[data-exercise-hints]').text()).toContain('Keep the e before -ons.');
    expect(clozeSection.text()).not.toContain('mangeons'); // Answer stays hidden on first miss

    // Second wrong attempt unlocks Reveal Answer
    await clozeSection.find('[data-exercise-check-button]').trigger('click');
    const revealBtn = clozeSection.find('[data-exercise-reveal-button]');
    expect(revealBtn.exists()).toBe(true);
    await revealBtn.trigger('click');
    expect(clozeSection.text()).toContain('mangeons');

    // Why? button emits openTheory
    await clozeSection.find('[data-exercise-why-button]').trigger('click');
    expect(wrapper.emitted('openTheory')?.[0]).toEqual([
      { label: 'Why?', ref: 'theory/present-tense', attributes: {} },
    ]);

    // Multiple choice correct selection
    const mcSection = wrapper.find('[data-exercise-id="ex-mc-1"]');
    const mcOption = mcSection.findAll('button').find((btn) => btn.text() === 'le pain');
    await mcOption?.trigger('click');
    await mcSection.find('[data-exercise-check-button]').trigger('click');
    expect(mcSection.text()).toContain('Exact match');

    // Word bank assembly
    const wbSection = wrapper.find('[data-exercise-id="ex-wb-1"]');
    for (const token of ['nous', 'mangeons', 'du', 'pain']) {
      const btn = wbSection.findAll('button').find((b) => b.text() === token);
      await btn?.trigger('click');
    }
    await wbSection.find('[data-exercise-check-button]').trigger('click');
    expect(wbSection.text()).toContain('Exact match');

    // Typed exercise with approximate accent feedback
    const typedSection = wrapper.find('[data-exercise-id="ex-typed-1"]');
    await typedSection.find('input').setValue('cafe');
    await typedSection.find('[data-exercise-check-button]').trigger('click');
    expect(typedSection.text()).toContain('Check diacritics / accents');

    const attempts = wrapper.emitted('exerciseAttempt') ?? [];
    expect(attempts.length).toBeGreaterThanOrEqual(5);
  });

  it('drops unsafe links and audio sources during rendering', () => {
    const doc: ProseMirrorNodeJson = {
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          attrs: { blockId: 'p-unsafe' },
          content: [
            {
              type: 'text',
              text: 'Click me',
              marks: [{ type: 'link', attrs: { href: 'javascript:alert(1)' } }],
            },
          ],
        },
        {
          type: 'audioBlock',
          attrs: {
            blockId: 'audio-bad',
            src: 'javascript:alert(1)',
            transcript: 'transcripts/d02.vtt',
          },
        },
      ],
    };

    const wrapper = mount(QrimDocumentRenderer, { props: { doc } });
    expect(wrapper.find('a').exists()).toBe(false);
    expect(wrapper.find('audio').exists()).toBe(false);
    expect(wrapper.text()).toContain('Audio clip unavailable.');
    expect(wrapper.text()).not.toContain('transcripts/d02.vtt');
  });
});

describe('QrimNoteEditor', () => {
  it('round-trips rich Markdown (bold, italic, code, bulletList, link, :word) cleanly', async () => {
    const initialMarkdown = [
      'Remember **nous mangeons** and *vous mangez* with `e` before `-ons`.',
      '',
      '- See [grammar notes](https://example.com/ger)',
      '- Key verb: :word[manger]{sense="fr-manger-1"}',
    ].join('\n');

    const wrapper = mount(QrimNoteEditor, {
      props: { modelValue: initialMarkdown },
      attachTo: document.body,
    });
    await flushPromises();

    // Touch-first >= 44px toolbar buttons and zero raw directive labels
    const toolbarButtons = wrapper.findAll('[role="toolbar"] button');
    expect(toolbarButtons.length).toBeGreaterThanOrEqual(6);
    for (const btn of toolbarButtons) {
      expect(btn.classes()).toContain('min-h-11');
    }
    expect(wrapper.find('[role="toolbar"]').text()).not.toContain(':word[');

    // Save button emits serialized Markdown round-tripping through @qrim/markdown
    await wrapper.find('[data-editor-save]').trigger('click');
    const saved = wrapper.emitted('save')?.[0]?.[0] as string;
    expect(saved).toBeDefined();

    expect(saved).toContain('**nous mangeons**');
    expect(saved).toContain('*vous mangez*');
    expect(saved).toContain('`e`');
    expect(saved).toContain('`-ons`');
    expect(saved).toContain('[grammar notes](https://example.com/ger)');
    expect(saved).toContain(':word[manger]{sense="fr-manger-1"}');
    expect(saved).toContain('- ');

    // Reparse with @qrim/markdown to verify zero diagnostics and intact directives
    const reparsed = markdownToProseMirrorDoc(saved);
    expect(reparsed.diagnostics).toEqual([]);
    const hasWordRef = JSON.stringify(reparsed.doc).includes('"type":"wordRef"');
    expect(hasWordRef).toBe(true);

    wrapper.unmount();
  });

  it('inserts word references via inline bar and supports Ctrl+Enter save and Escape cancel', async () => {
    const wrapper = mount(QrimNoteEditor, {
      props: { modelValue: 'Note: ' },
      attachTo: document.body,
    });
    await flushPromises();

    // Open Word reference inline bar and insert a word ref
    await wrapper.find('[data-toolbar-word]').trigger('click');
    await wrapper.find('input[aria-label="Word label"]').setValue('parler');
    await wrapper.find('input[aria-label="Lexicon sense key"]').setValue('fr-parler-1');
    await wrapper.find('form').trigger('submit');
    await flushPromises();

    // Press Ctrl+Enter inside ProseMirror surface
    const editable = wrapper.find('.ProseMirror');
    await editable.trigger('keydown', { key: 'Enter', ctrlKey: true });
    const savedEvents = wrapper.emitted('save') ?? [];
    expect(savedEvents.length).toBeGreaterThanOrEqual(1);
    const savedMd = savedEvents[0]?.[0] as string;
    expect(savedMd).toContain(':word[parler]{sense="fr-parler-1"}');

    // Press Escape to cancel
    await editable.trigger('keydown', { key: 'Escape' });
    expect(wrapper.emitted('cancel')).toHaveLength(1);

    wrapper.unmount();
  });

  it('syncs external modelValue updates and toolbar formatting commands', async () => {
    const wrapper = mount(QrimNoteEditor, {
      props: { modelValue: 'Initial text' },
      attachTo: document.body,
    });
    await flushPromises();

    await wrapper.setProps({ modelValue: 'Updated **bold** note' });
    await flushPromises();

    await wrapper.find('[data-editor-save]').trigger('click');
    expect(wrapper.emitted('save')?.[0]?.[0]).toBe('Updated **bold** note');

    await wrapper.find('[data-toolbar-bullet-list]').trigger('click');
    await flushPromises();
    const updates = wrapper.emitted('update:modelValue') ?? [];
    const latest = updates[updates.length - 1]?.[0] as string;
    expect(latest).toContain('- Updated **bold** note');

    wrapper.unmount();
  });
});
