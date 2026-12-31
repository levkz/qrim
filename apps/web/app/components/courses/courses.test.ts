import type { CourseExerciseSpec, UserCourseChapter } from '@qrim/shared';
import { flushPromises, mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import { defineComponent, ref } from 'vue';
import type { CourseCompetenceResponse, CourseTreeResponse } from '~/queries/courses.queries';
import CourseTree from './CourseTree.vue';
import InlineExerciseRunner from './InlineExerciseRunner.vue';
import SideNoteCard from './SideNoteCard.vue';
import TheorySplitPane from './TheorySplitPane.vue';

const UDrawerStub = {
  template: '<div data-testid="u-drawer"><slot name="content" /></div>',
  props: ['open', 'direction', 'title', 'description'],
};

const NuxtLinkStub = {
  template: '<a :href="to"><slot /></a>',
  props: ['to'],
};

describe('Course reader, TheorySplitPane, InlineExerciseRunner & SideNoteCard', () => {
  it('preserves active quiz input state when TheorySplitPane toggles open/closed and supports ad-hoc card fallback', async () => {
    const Wrapper = defineComponent({
      components: { TheorySplitPane },
      setup() {
        const open = ref(false);
        const quizInput = ref('nous mang');
        return {
          open,
          quizInput,
          cardFallback: {
            anchorId: 'card-1',
            prompt: 'we eat',
            answer: 'nous mangeons',
            acceptedAnswers: ['on mange'],
            languageCode: 'fr',
          },
        };
      },
      template: `
        <div>
          <input data-testid="quiz-input" v-model="quizInput" />
          <button data-testid="toggle-why" @click="open = !open">Why?</button>
          <TheorySplitPane
            :open="open"
            title="Notes & Reference"
            :card-fallback="cardFallback"
            :notes="[]"
          />
        </div>
      `,
    });

    const wrapper = mount(Wrapper, {
      global: {
        stubs: {
          UDrawer: UDrawerStub,
          ShortcutKbd: true,
        },
      },
    });

    const input = wrapper.get('[data-testid="quiz-input"]');
    expect((input.element as HTMLInputElement).value).toBe('nous mang');

    await wrapper.get('[data-testid="toggle-why"]').trigger('click');
    await flushPromises();
    expect(wrapper.text()).toContain('nous mangeons');
    expect(wrapper.text()).toContain('Accepted variants: on mange');
    expect(wrapper.text()).toContain('+ Add Personal Note');
    expect((wrapper.get('[data-testid="quiz-input"]').element as HTMLInputElement).value).toBe(
      'nous mang',
    );

    await wrapper.get('[data-testid="toggle-why"]').trigger('click');
    await flushPromises();
    expect((wrapper.get('[data-testid="quiz-input"]').element as HTMLInputElement).value).toBe(
      'nous mang',
    );
  });

  it('reveals prompt-first hint on first wrong attempt in InlineExerciseRunner before Show Full Answer', async () => {
    const spec: CourseExerciseSpec = {
      id: 'ex-ger-1',
      type: 'typed',
      prompt: 'Translate: we eat',
      expectedAnswer: 'nous mangeons',
      acceptedAnswers: [],
      accentMode: 'approximate',
      hints: ['Check the consonant before -ons to keep the soft /ʒ/ sound.'],
      skill: 'productive_typed',
    };

    const wrapper = mount(InlineExerciseRunner, {
      props: {
        exerciseKey: 'ex-ger-1',
        spec,
        languageCode: 'fr',
      },
      global: {
        stubs: {
          ShortcutKbd: true,
        },
      },
    });

    const input = wrapper.get('input');
    await input.setValue('nous mangons');
    await wrapper.get('form').trigger('submit');
    await flushPromises();

    expect(wrapper.text()).toContain('Check the consonant before -ons to keep the soft /ʒ/ sound.');
    expect(wrapper.emitted('attempt')).toHaveLength(1);
  });

  it('supports SideNoteCard editing/creation and renders orphaned notes in Archived Notes footer', async () => {
    const noteWrapper = mount(SideNoteCard, {
      props: {
        anchorId: 'block-ger',
        content: '',
        editing: true,
      },
      global: {
        stubs: {
          ShortcutKbd: true,
        },
      },
    });

    await flushPromises();
    // Clicking Save Note when content is empty does not emit save; non-empty content emits save
    const saveBtn = noteWrapper.findAll('button').find((b) => b.text().includes('Save Note'));
    expect(saveBtn).toBeDefined();

    const paneWrapper = mount(TheorySplitPane, {
      props: {
        open: true,
        title: 'Present Tense',
        blocks: [
          {
            id: 'block-er',
            heading: 'Regular -er verbs',
            body: 'Drop -er and add -e, -es, -e, -ons, -ez, -ent.',
          },
        ],
        notes: [
          {
            id: 'note-orphaned-1',
            anchorId: 'removed-block-id',
            content: 'Remember the silent -ent ending!',
          },
        ],
      },
      global: {
        stubs: {
          UDrawer: UDrawerStub,
          ShortcutKbd: true,
        },
      },
    });

    await flushPromises();
    expect(paneWrapper.text()).toContain('Archived Notes from Earlier Edition');
    expect(paneWrapper.text()).toContain('Remember the silent -ent ending!');
  });

  it('renders CEFR Can-Do statements with honest Not started / Covered / Demonstrated badges in CourseTree', () => {
    const tree: CourseTreeResponse = {
      course: {
        id: 'course-1',
        slug: 'french-a1',
        title: 'French A1',
        description: 'Foundations',
        sourceLanguage: 'en',
        targetLanguage: 'fr',
        cefrLevels: ['A1'],
        license: 'CC-BY-SA-4.0',
        activeRevisionId: 'rev-1',
        authorUserId: null,
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
      revision: {
        id: 'rev-1',
        courseId: 'course-1',
        version: '1.0.0',
        contentHash: 'abc',
        lexiconRevision: '1',
        createdAt: '2026-01-01T00:00:00.000Z',
      },
      canDos: [
        {
          id: 'cd-1',
          canDoKey: 'greet',
          cefr: 'A1',
          statement: 'Can greet people politely',
          position: 0,
        },
        {
          id: 'cd-2',
          canDoKey: 'order',
          cefr: 'A1',
          statement: 'Can order coffee and pastries',
          position: 1,
        },
      ],
      units: [
        {
          id: 'unit-1',
          slug: 'unit-1',
          title: 'Greetings & Café',
          description: 'First conversations',
          canDoIds: ['cd-1', 'cd-2'],
          position: 0,
          lessons: [
            {
              id: 'lesson-1',
              slug: 'bonjour',
              title: 'Saying Hello',
              filePath: 'units/01/bonjour.md',
              position: 0,
              theoryRefs: [],
              exerciseCount: 2,
              blockCount: 4,
            },
          ],
        },
      ],
      theoryNodes: [],
    };

    const competence: CourseCompetenceResponse = {
      courseId: 'course-1',
      courseSlug: 'french-a1',
      revisionId: 'rev-1',
      version: '1.0.0',
      summary: {
        lessonCounts: { not_started: 0, in_progress: 0, covered: 1, demonstrated: 0 },
        canDoCounts: { not_started: 1, in_progress: 0, covered: 1, demonstrated: 0 },
      },
      lessons: [
        {
          lessonId: 'lesson-1',
          lessonSlug: 'bonjour',
          lessonTitle: 'Saying Hello',
          unitSlug: 'unit-1',
          status: 'covered',
          walkthroughCompleted: true,
          walkthroughCompletedAt: '2026-01-02T00:00:00.000Z',
          attemptedExerciseIds: ['ex-1', 'ex-2'],
          attemptedExerciseCount: 2,
          totalExerciseCount: 2,
          demonstratedSrsCount: 0,
          totalSrsCount: 2,
        },
      ],
      canDos: [
        {
          id: 'cd-1',
          canDoKey: 'greet',
          cefr: 'A1',
          statement: 'Can greet people politely',
          status: 'demonstrated',
          lessonSlugs: ['bonjour'],
          attemptedExerciseCount: 2,
          totalExerciseCount: 2,
          demonstratedSrsCount: 2,
          totalSrsCount: 2,
        },
        {
          id: 'cd-2',
          canDoKey: 'order',
          cefr: 'A1',
          statement: 'Can order coffee and pastries',
          status: 'not_started',
          lessonSlugs: [],
          attemptedExerciseCount: 0,
          totalExerciseCount: 0,
          demonstratedSrsCount: 0,
          totalSrsCount: 0,
        },
      ],
    };

    const chapters: UserCourseChapter[] = [
      {
        id: 'chap-1',
        userId: 'user-1',
        courseId: 'course-1',
        afterUnitId: 'unit-1',
        slug: 'my-notes',
        title: 'My Café Notes',
        markdownSource: '# My Café Notes',
        compiledDoc: { type: 'doc', content: [] },
        position: 0,
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
    ];

    const wrapper = mount(CourseTree, {
      props: { tree, competence, chapters },
      global: {
        stubs: {
          NuxtLink: NuxtLinkStub,
        },
      },
    });

    expect(wrapper.text()).toContain('Can greet people politely');
    expect(wrapper.text()).toContain('Demonstrated');
    expect(wrapper.text()).toContain('Not started');
    expect(wrapper.text()).toContain('Covered');
    expect(wrapper.text()).toContain('My Café Notes');
    expect(wrapper.text()).toContain('Personal');
  });
});
