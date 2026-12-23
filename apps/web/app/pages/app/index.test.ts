import type { Loadout, LoadoutDueCounts } from '@qrim/shared';
import { mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { computed, ref } from 'vue';
import type { LoadoutDueCountsMap } from '~/composables/use-loadouts';
import type { ReviewQueueSyncState } from '~/composables/use-review-queue';
import AppDashboardPage from './index.vue';

const mockPush = vi.fn();

// Nuxt auto-imports & compiler macros stubbed for Vitest.
(globalThis as Record<string, unknown>).definePageMeta = vi.fn();
(globalThis as Record<string, unknown>).useRouter = () => ({ push: mockPush });

const mockTodayCounts = ref<LoadoutDueCounts>({ total: 0, newCount: 0, reviewCount: 0 });
const mockOfflineCount = ref(0);
const mockPinnedLoadouts = ref<ReadonlyArray<Loadout>>([]);
const mockDueCountsById = ref<LoadoutDueCountsMap>({});
const mockHasAnyDecks = ref(false);
const mockIsLoading = ref(false);
const mockIsOnline = ref(true);
const mockError = ref<Error | null>(null);
const mockSyncState = ref<ReviewQueueSyncState>({ status: 'idle', pendingCount: 0 });
const mockFlushNow = vi
  .fn()
  .mockResolvedValue({ status: 'idle', flushedCount: 0, pendingCount: 0 });
const mockPrefetchDue = vi.fn().mockResolvedValue(undefined);

vi.mock('~/composables/use-loadouts', () => ({
  useLoadouts: () => ({
    todayLoadout: computed(() => null),
    todayDueCounts: computed(() => mockTodayCounts.value),
    offlineTodayCount: computed(() => mockOfflineCount.value),
    loadouts: computed(() => mockPinnedLoadouts.value),
    pinnedLoadouts: computed(() => mockPinnedLoadouts.value),
    dueCountsById: computed(() => mockDueCountsById.value),
    hasAnyDecks: computed(() => mockHasAnyDecks.value),
    isLoading: computed(() => mockIsLoading.value),
    isOnline: computed(() => mockIsOnline.value),
    error: computed(() => mockError.value),
    isMutating: computed(() => false),
    createLoadout: vi.fn(),
    updateLoadout: vi.fn(),
    deleteLoadout: vi.fn(),
    prefetchDue: mockPrefetchDue,
    refresh: vi.fn(),
  }),
}));

vi.mock('~/composables/use-review-queue', () => ({
  useReviewQueue: () => ({
    syncState: mockSyncState,
    enqueueReview: vi.fn(),
    flushNow: mockFlushNow,
    refreshPendingCount: vi.fn(),
  }),
}));

function makePinnedLoadout(id: string, name: string): Loadout {
  return {
    id,
    userId: 'user-1',
    slug: null,
    name,
    description: '',
    isBuiltin: false,
    isPinned: true,
    isPublic: false,
    sources: { deckIds: [], smartTagIds: [], smartTagQueries: [] },
    filters: { includeFacets: [], excludeTags: [] },
    session: {
      modes: ['productive_typed'],
      directions: [],
      interleaveContrasts: false,
      includeNew: true,
      maxNew: 20,
      maxReviews: 100,
      desiredRetention: null,
    },
    createdAt: '2026-12-20T08:00:00.000Z',
    updatedAt: '2026-12-20T08:00:00.000Z',
  };
}

const UButtonStub = {
  template:
    '<button :type="type || \'button\'" @click="$emit(\'click\', $event)"><slot /></button>',
  props: ['to', 'type', 'color', 'variant', 'size', 'loading', 'disabled'],
  emits: ['click'],
};

const UAlertStub = {
  template: '<div role="alert">{{ title }}</div>',
  props: ['title', 'color', 'variant'],
};

function mountDashboard() {
  return mount(AppDashboardPage, {
    global: {
      stubs: {
        UButton: UButtonStub,
        UAlert: UAlertStub,
      },
    },
  });
}

describe('/app dashboard (Spec 01)', () => {
  beforeEach(() => {
    mockPush.mockReset();
    mockFlushNow.mockClear();
    mockPrefetchDue.mockClear();
    mockTodayCounts.value = { total: 0, newCount: 0, reviewCount: 0 };
    mockOfflineCount.value = 0;
    mockPinnedLoadouts.value = [];
    mockDueCountsById.value = {};
    mockHasAnyDecks.value = false;
    mockIsLoading.value = false;
    mockIsOnline.value = true;
    mockError.value = null;
    mockSyncState.value = { status: 'idle', pendingCount: 0 };
  });

  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('renders loading skeleton state without layout jump', () => {
    mockIsLoading.value = true;
    const wrapper = mountDashboard();
    expect(wrapper.find('.animate-pulse').exists()).toBe(true);
    expect(wrapper.text()).not.toContain("Start Today's Session");
  });

  it('renders empty_no_decks onboarding when user has 0 decks', () => {
    mockHasAnyDecks.value = false;
    const wrapper = mountDashboard();
    expect(wrapper.text()).toContain('Start Pilot French A1 Course');
    expect(wrapper.text()).toContain('Import / Create Your First Deck');
  });

  it('renders all_caught_up state when decks exist and today due === 0', () => {
    mockHasAnyDecks.value = true;
    mockTodayCounts.value = { total: 0, newCount: 0, reviewCount: 0 };
    const wrapper = mountDashboard();
    expect(wrapper.text()).toContain("You're caught up for today.");
    expect(wrapper.text()).toContain('Practice Custom Loadout');
  });

  it('renders ready_with_due and launches Today via click or Enter', async () => {
    mockHasAnyDecks.value = true;
    mockTodayCounts.value = { total: 23, newCount: 5, reviewCount: 18 };
    const wrapper = mountDashboard();

    expect(wrapper.text()).toContain('18 Reviews · 5 New');
    expect(wrapper.text()).toContain("Start Today's Session");

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    expect(mockPush).toHaveBeenCalledWith('/app/study/today');

    wrapper.unmount();
  });

  it('renders offline_cached state when offline with cached cards', () => {
    mockIsOnline.value = false;
    mockOfflineCount.value = 12;
    const wrapper = mountDashboard();
    expect(wrapper.text()).toContain('Offline · 12 cached cards ready');
    expect(wrapper.text()).toContain("Start Today's Session");
    wrapper.unmount();
  });

  it('launches pinned loadout via 1-9 shortcut', () => {
    mockHasAnyDecks.value = true;
    mockTodayCounts.value = { total: 5, newCount: 1, reviewCount: 4 };
    const loadout = makePinnedLoadout('loadout-verbs', 'French Verbs');
    mockPinnedLoadouts.value = [loadout];
    mockDueCountsById.value = {
      'loadout-verbs': { total: 8, newCount: 2, reviewCount: 6 },
    };

    const wrapper = mountDashboard();
    expect(wrapper.text()).toContain('French Verbs');

    window.dispatchEvent(new KeyboardEvent('keydown', { key: '1' }));
    expect(mockPush).toHaveBeenCalledWith('/app/study/loadout-verbs');

    wrapper.unmount();
  });
});
