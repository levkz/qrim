import type { LoadoutDueCard } from '@qrim/shared';
import { flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { computed, nextTick, ref } from 'vue';
import type { ReviewQueueSyncState } from '~/composables/use-review-queue';
import type { ReviewSessionState } from '~/composables/use-review-session';
import { useWorkspaceStore } from '~/stores/workspace';
import StudySessionPage from './[loadoutId].vue';

const mockPush = vi.fn();

(globalThis as Record<string, unknown>).definePageMeta = vi.fn();
(globalThis as Record<string, unknown>).useRoute = () => ({ params: { loadoutId: 'today' } });
(globalThis as Record<string, unknown>).useRouter = () => ({ push: mockPush });

function makeCard(
  id: string,
  front: string,
  back: string,
  options?: {
    skillTemplate?: LoadoutDueCard['skillTemplate'];
    direction?: LoadoutDueCard['direction'];
    acceptedAnswers?: string[];
  },
): LoadoutDueCard {
  const previewItem = {
    state: 'learning' as const,
    scheduledDays: 0,
    dueAt: '2026-12-23T10:10:00.000Z',
    stability: 1,
    difficulty: 5,
  };
  return {
    id,
    userId: 'user-1',
    deckId: '01941234-0000-7000-8000-000000000001',
    targetItemType: 'deck_card',
    targetItemId: id,
    targetRevision: null,
    senseId: null,
    lexemeId: null,
    siblingGroupKey: null,
    skillTemplate: options?.skillTemplate ?? 'receptive_recall',
    direction: options?.direction ?? 'l2_to_l1',
    state: 'new',
    stability: 0,
    difficulty: 0,
    reps: 0,
    lapses: 0,
    scheduledDays: 0,
    learningStep: 0,
    dueAt: '2026-12-23T10:00:00.000Z',
    lastReviewAt: null,
    buriedUntil: null,
    suspended: false,
    schedulerId: 'fsrs-6',
    paramsHash: '0123456789abcdef',
    desiredRetention: 0.9,
    createdAt: '2026-12-20T08:00:00.000Z',
    updatedAt: '2026-12-20T08:00:00.000Z',
    content: {
      front,
      back,
      acceptedAnswers: options?.acceptedAnswers ?? [back, 'to eat (alt)'],
      languageCode: 'fr',
      facets: {
        pos: 'verb',
        cefr: 'A1',
        topics: [],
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

const mockStatus = ref<'loading' | 'active' | 'completed' | 'error'>('active');
const mockCurrentCard = ref<LoadoutDueCard | null>(null);
const mockRemaining = ref(1);
const mockCompleted = ref(0);
const mockSyncState = ref<ReviewQueueSyncState>({ status: 'idle', pendingCount: 0 });
const mockSubmitGrade = vi.fn();
const mockFlushNow = vi
  .fn()
  .mockResolvedValue({ status: 'idle', flushedCount: 0, pendingCount: 0 });
const mockReload = vi.fn().mockResolvedValue(undefined);

vi.mock('~/composables/use-annotations', () => ({
  useAnnotations: () => ({
    annotations: computed(() => []),
    isLoading: computed(() => false),
    error: computed(() => null),
    isMutating: computed(() => false),
    createAnnotation: vi.fn(),
    updateAnnotation: vi.fn(),
    deleteAnnotation: vi.fn(),
    refresh: vi.fn(),
  }),
}));

vi.mock('~/composables/use-review-session', () => ({
  useReviewSession: () => ({
    state: computed<ReviewSessionState>(() => {
      if (mockStatus.value === 'loading') {
        return { status: 'loading' };
      }
      if (mockStatus.value === 'error') {
        return { status: 'error', message: 'Network error' };
      }
      if (mockStatus.value === 'completed' || !mockCurrentCard.value) {
        return {
          status: 'completed',
          completedCount: mockCompleted.value,
          source: 'network',
        };
      }
      return {
        status: 'active',
        currentCard: mockCurrentCard.value,
        remainingCount: mockRemaining.value,
        completedCount: mockCompleted.value,
        source: 'network',
      };
    }),
    currentCard: computed(() => mockCurrentCard.value),
    remainingCount: computed(() => mockRemaining.value),
    completedCount: computed(() => mockCompleted.value),
    intervalPreview: computed(() => mockCurrentCard.value?.preview ?? null),
    source: computed(() => 'network'),
    syncState: mockSyncState,
    isSubmitting: ref(false),
    submitGrade: mockSubmitGrade,
    reload: mockReload,
    flushNow: mockFlushNow,
  }),
}));

const UButtonStub = {
  template:
    '<button :type="type || \'button\'" @click="$emit(\'click\', $event)"><slot /></button>',
  props: ['to', 'type', 'color', 'variant', 'size', 'loading', 'disabled'],
  emits: ['click'],
};

function mountStudySession() {
  return mount(StudySessionPage, {
    attachTo: document.body,
    global: {
      stubs: {
        UButton: UButtonStub,
      },
    },
  });
}

describe('/app/study/[loadoutId] flashcard session (Spec 02)', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    mockPush.mockReset();
    mockFlushNow.mockClear();
    mockSubmitGrade.mockReset();
    mockStatus.value = 'active';
    mockCurrentCard.value = makeCard('card-1', 'manger', 'to eat');
    mockRemaining.value = 1;
    mockCompleted.value = 0;
    mockSyncState.value = { status: 'idle', pendingCount: 0 };
  });

  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('flips flashcard on touch click and displays 4-grade FSRS intervals', async () => {
    const wrapper = mountStudySession();

    expect(wrapper.text()).toContain('manger');
    expect(wrapper.text()).toContain('Show Answer');
    expect(wrapper.text()).not.toContain('to eat');

    const showButton = wrapper.findAll('button').find((b) => b.text().includes('Show Answer'));
    await showButton?.trigger('click');

    expect(wrapper.text()).toContain('to eat');
    expect(wrapper.text()).toContain('Again');
    expect(wrapper.text()).toContain('Hard');
    expect(wrapper.text()).toContain('Good');
    expect(wrapper.text()).toContain('Easy');
    expect(wrapper.text()).toContain('4d');
    expect(wrapper.text()).toContain('11d');

    wrapper.unmount();
  });

  it('supports Space to flip and 1-4 / a,h,g,e keyboard grading', async () => {
    mockSubmitGrade.mockImplementation(async () => {
      mockRemaining.value = 0;
      mockCompleted.value = 1;
      mockCurrentCard.value = null;
      mockStatus.value = 'completed';
      return {
        reviewId: 'rev-1',
        cardId: 'card-1',
        requeued: false,
        scheduledDays: 4,
        nextState: 'review',
        nextDueAt: '2026-12-27T10:00:00.000Z',
        updatedCard: makeCard('card-1', 'manger', 'to eat'),
      };
    });

    const wrapper = mountStudySession();

    // Flip with Space
    window.dispatchEvent(new KeyboardEvent('keydown', { key: ' ' }));
    await flushPromises();
    expect(wrapper.text()).toContain('to eat');

    // Grade Good with 'g'
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'g' }));
    await flushPromises();

    expect(mockSubmitGrade).toHaveBeenCalledWith(
      expect.objectContaining({
        rating: 3,
      }),
    );
    expect(wrapper.text()).toContain('Session Complete');
    expect(wrapper.text()).toContain('1 card reviewed');
    expect(wrapper.text()).toContain('Back to Today');

    wrapper.unmount();
  });

  it('exits session and flushes queue on Escape', () => {
    const wrapper = mountStudySession();
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(mockFlushNow).toHaveBeenCalledTimes(1);
    expect(mockPush).toHaveBeenCalledWith('/app');
    wrapper.unmount();
  });

  it('renders TypingQuiz for productive_typed cards, supports Ctrl+P inside input, freezes on DiffFeedback, and confirms via Enter', async () => {
    const store = useWorkspaceStore();
    const typedCard = makeCard('card-typed-1', 'café', 'coffee', {
      skillTemplate: 'productive_typed',
      direction: 'l1_to_l2',
      acceptedAnswers: ['café', 'un café'],
    });
    mockCurrentCard.value = typedCard;
    mockSubmitGrade.mockImplementation(async () => {
      mockRemaining.value = 0;
      mockCompleted.value = 1;
      mockCurrentCard.value = null;
      mockStatus.value = 'completed';
      return {
        reviewId: 'rev-typed-1',
        cardId: typedCard.id,
        requeued: false,
        scheduledDays: 4,
        nextState: 'review',
        nextDueAt: '2026-12-27T10:00:00.000Z',
        updatedCard: typedCard,
      };
    });

    const wrapper = mountStudySession();
    const input = wrapper.find('input');
    expect(input.exists()).toBe(true);
    expect(wrapper.text()).toContain('coffee');

    // Ctrl+P works even while focus is inside the input element
    input.element.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'p', ctrlKey: true, bubbles: true }),
    );
    await nextTick();
    expect(store.composeEnabled).toBe(false);

    input.element.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'p', ctrlKey: true, bubbles: true }),
    );
    await nextTick();
    expect(store.composeEnabled).toBe(true);

    // Submit accent_mismatch answer -> freezes on DiffFeedback, highlights Good, never auto-advances
    input.element.value = 'cafe';
    await input.trigger('input');
    await wrapper.find('form').trigger('submit');
    await flushPromises();

    expect(wrapper.text()).toContain('Check diacritics / accents');
    expect(wrapper.find('button[data-suggested="true"]').text()).toContain('Good');
    expect(mockSubmitGrade).not.toHaveBeenCalled();

    // Toggling TheorySplitPane preserves typed input & diff feedback
    store.openTheory('fr-a1#accents');
    await nextTick();
    store.theoryDrawerOpen = false;
    await nextTick();
    expect(wrapper.text()).toContain('Check diacritics / accents');
    expect(wrapper.find('input').element.value).toBe('cafe');

    // Enter confirms suggested Good rating (3) with answer metadata
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    await flushPromises();

    expect(mockSubmitGrade).toHaveBeenCalledWith(
      expect.objectContaining({
        rating: 3,
        answerGiven: 'cafe',
        correct: true,
      }),
    );
    expect(wrapper.text()).toContain('Session Complete');
    wrapper.unmount();
  });

  it('allows switching a productive_typed card to flip fallback and resets input when requeued', async () => {
    const typedCard = makeCard('card-typed-2', 'nous mangeons', 'we are eating', {
      skillTemplate: 'productive_typed',
      direction: 'l1_to_l2',
      acceptedAnswers: ['nous mangeons'],
    });
    mockCurrentCard.value = typedCard;

    const wrapper = mountStudySession();
    const flipBtn = wrapper.findAll('button').find((b) => b.text().includes('Switch to Flip Card'));
    await flipBtn?.trigger('click');

    expect(wrapper.find('input').exists()).toBe(false);
    expect(wrapper.text()).toContain('Show Answer');

    const showBtn = wrapper.findAll('button').find((b) => b.text().includes('Show Answer'));
    await showBtn?.trigger('click');
    expect(wrapper.text()).toContain('nous mangeons');

    wrapper.unmount();

    // Requeued same-id card clears TypingQuiz state cleanly
    mockSubmitGrade.mockResolvedValue({
      reviewId: 'rev-req-1',
      cardId: typedCard.id,
      requeued: true,
      scheduledDays: 0,
      nextState: 'learning',
      nextDueAt: '2026-12-23T10:10:00.000Z',
      updatedCard: typedCard,
    });
    const requeueWrapper = mountStudySession();
    const input = requeueWrapper.find('input');
    input.element.value = 'xyz';
    await input.trigger('input');
    await requeueWrapper.find('form').trigger('submit');
    await flushPromises();

    window.dispatchEvent(new KeyboardEvent('keydown', { key: '1' }));
    await flushPromises();

    expect(mockSubmitGrade).toHaveBeenCalledWith(
      expect.objectContaining({ rating: 1, answerGiven: 'xyz', correct: false }),
    );
    expect(requeueWrapper.find('input').element.value).toBe('');
    expect(requeueWrapper.text()).toContain('Re-visiting');
    requeueWrapper.unmount();
  });
});
