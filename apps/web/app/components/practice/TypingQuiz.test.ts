import type { LoadoutDueCard } from '@qrim/shared';
import { flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { nextTick } from 'vue';
import { useWorkspaceStore } from '~/stores/workspace';
import TypingQuiz from './TypingQuiz.vue';

function makeTypedCard(
  overrides?: Partial<LoadoutDueCard['content']> & { id?: string },
): LoadoutDueCard {
  const previewItem = {
    state: 'learning' as const,
    scheduledDays: 0,
    dueAt: '2026-12-24T10:10:00.000Z',
    stability: 1,
    difficulty: 5,
  };
  return {
    id: overrides?.id ?? 'card-typed-1',
    userId: 'user-1',
    deckId: '01941234-0000-7000-8000-000000000001',
    targetItemType: 'deck_card',
    targetItemId: overrides?.id ?? 'card-typed-1',
    targetRevision: null,
    senseId: null,
    lexemeId: null,
    siblingGroupKey: null,
    skillTemplate: 'productive_typed',
    direction: 'l1_to_l2',
    state: 'new',
    stability: 0,
    difficulty: 0,
    reps: 0,
    lapses: 0,
    scheduledDays: 0,
    learningStep: 0,
    dueAt: '2026-12-24T10:00:00.000Z',
    lastReviewAt: null,
    buriedUntil: null,
    suspended: false,
    schedulerId: 'fsrs-6',
    paramsHash: '0123456789abcdef',
    desiredRetention: 0.9,
    createdAt: '2026-12-20T08:00:00.000Z',
    updatedAt: '2026-12-20T08:00:00.000Z',
    content: {
      front: overrides?.front ?? 'café',
      back: overrides?.back ?? 'coffee',
      acceptedAnswers: overrides?.acceptedAnswers ?? ['café', 'un café'],
      languageCode: overrides?.languageCode ?? 'fr',
      facets: overrides?.facets ?? {
        pos: 'noun',
        cefr: 'A1',
        topics: ['topic:food'],
        grammar: [],
        userTags: [],
      },
    },
    preview: {
      again: { ...previewItem, scheduledDays: 0 },
      hard: { ...previewItem, scheduledDays: 1 },
      good: { ...previewItem, scheduledDays: 4 },
      easy: { ...previewItem, scheduledDays: 11 },
    },
  };
}

describe('TypingQuiz', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
  });

  afterEach(() => {
    vi.useRealTimers();
    document.body.innerHTML = '';
  });

  it('uses >= 16px input font size and expands e/ -> é live when compose is ON', async () => {
    const store = useWorkspaceStore();
    const wrapper = mount(TypingQuiz, {
      props: { card: makeTypedCard() },
    });

    const input = wrapper.find('input');
    expect(input.classes()).toContain('text-base');

    const el = input.element;
    el.value = 'cafe/';
    el.setSelectionRange(5, 5);
    await input.trigger('input');

    expect(el.value).toBe('café');

    // Toggle compose OFF via pill button and verify raw trigger stays untouched
    const composeBtn = wrapper.findAll('button').find((btn) => btn.text().includes('Compose: ON'));
    expect(composeBtn).toBeDefined();
    await composeBtn?.trigger('click');
    expect(store.composeEnabled).toBe(false);

    el.value = 'e/';
    el.setSelectionRange(2, 2);
    await input.trigger('input');
    expect(el.value).toBe('e/');
  });

  it('inserts accented character at caret when tapping an AccentScriptBar chip', async () => {
    const wrapper = mount(TypingQuiz, {
      props: { card: makeTypedCard() },
    });

    const input = wrapper.find('input');
    const el = input.element;
    el.value = 'cafs';
    el.setSelectionRange(3, 3);
    await input.trigger('input');
    el.setSelectionRange(3, 3);

    const chip = wrapper.find('button[aria-label="Insert é"]');
    expect(chip.exists()).toBe(true);
    await chip.trigger('click');
    await nextTick();

    expect(el.value).toBe('cafés');
    expect(el.selectionStart).toBe(4);
  });

  it('emits switchToFlip for the one-handed mobile flip card fallback', async () => {
    const wrapper = mount(TypingQuiz, {
      props: { card: makeTypedCard() },
    });

    const fallbackBtn = wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Switch to Flip Card'));
    expect(fallbackBtn).toBeDefined();
    await fallbackBtn?.trigger('click');

    expect(wrapper.emitted('switchToFlip')).toHaveLength(1);
  });

  it('freezes on DiffFeedback without auto-advancing on accent_mismatch, close, and incorrect', async () => {
    vi.useFakeTimers();

    // 1. approximate accent_mismatch -> suggests 3 Good with warning, never auto-advances
    const accentWrapper = mount(TypingQuiz, {
      props: { card: makeTypedCard({ front: 'café', back: 'coffee' }) },
    });
    const accentInput = accentWrapper.find('input');
    accentInput.element.value = 'cafe';
    await accentInput.trigger('input');
    await accentWrapper.find('form').trigger('submit');
    await flushPromises();

    vi.advanceTimersByTime(10_000);
    await flushPromises();

    expect(accentWrapper.text()).toContain('Check diacritics / accents');
    expect(accentWrapper.find('button[data-suggested="true"]').text()).toContain('Good');
    expect(accentWrapper.emitted('confirm')).toBeUndefined();

    // Explicit override to Hard (2)
    const hardBtn = accentWrapper.findAll('button').find((b) => b.text().includes('Hard'));
    await hardBtn?.trigger('click');
    expect(accentWrapper.emitted('confirm')).toEqual([[2, { answerGiven: 'cafe', correct: true }]]);

    // 2. strict accent mode turns cafe vs café into close (2 Hard), never accent_mismatch
    const store = useWorkspaceStore();
    store.setAccentMode('strict');
    const strictWrapper = mount(TypingQuiz, {
      props: { card: makeTypedCard({ front: 'café', back: 'coffee' }) },
    });
    const strictInput = strictWrapper.find('input');
    strictInput.element.value = 'cafe';
    await strictInput.trigger('input');
    await strictWrapper.find('form').trigger('submit');
    await flushPromises();

    expect(strictWrapper.text()).toContain('Close — check spelling');
    expect(strictWrapper.find('button[data-suggested="true"]').text()).toContain('Hard');
    expect(strictWrapper.emitted('confirm')).toBeUndefined();

    // 3. incorrect (<0.7) freezes with Again (1) highlighted and requires explicit Continue
    const wrongWrapper = mount(TypingQuiz, {
      props: {
        card: makeTypedCard({ front: 'nous mangeons', back: 'we are eating', acceptedAnswers: [] }),
      },
    });
    const wrongInput = wrongWrapper.find('input');
    wrongInput.element.value = 'xyz';
    await wrongInput.trigger('input');
    await wrongWrapper.find('form').trigger('submit');
    await flushPromises();

    vi.advanceTimersByTime(10_000);
    await flushPromises();

    expect(wrongWrapper.text()).toContain('Not quite — review the difference');
    expect(wrongWrapper.find('button[data-suggested="true"]').text()).toContain('Again');
    expect(wrongWrapper.emitted('confirm')).toBeUndefined();

    const continueBtn = wrongWrapper.findAll('button').find((b) => b.text().includes('Continue'));
    await continueBtn?.trigger('click');
    expect(wrongWrapper.emitted('confirm')).toEqual([[1, { answerGiven: 'xyz', correct: false }]]);
  });

  it('preserves typed input and diff feedback when TheorySplitPane toggles open/closed', async () => {
    const store = useWorkspaceStore();
    const wrapper = mount(TypingQuiz, {
      props: {
        card: makeTypedCard({ front: 'nous mangeons', back: 'we are eating', acceptedAnswers: [] }),
      },
    });

    const input = wrapper.find('input');
    input.element.value = 'nous mangons';
    await input.trigger('input');

    store.openTheory('fr-a1#ger');
    await nextTick();
    expect(wrapper.find('input').element.value).toBe('nous mangons');

    await wrapper.find('form').trigger('submit');
    await flushPromises();
    expect(wrapper.text()).toContain('Close — check spelling');

    store.theoryDrawerOpen = false;
    await nextTick();
    expect(wrapper.find('input').element.value).toBe('nous mangons');
    expect(wrapper.text()).toContain('Close — check spelling');
  });
});
