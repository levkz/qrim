<script setup lang="ts">
import { BUILTIN_MAPPINGS, createMapping } from '@qrim/input-mapping';
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import SideNoteCard from '~/components/courses/SideNoteCard.vue';
import TheorySplitPane, { type PersonalNoteItem } from '~/components/courses/TheorySplitPane.vue';
import AccentScriptBar from '~/components/practice/AccentScriptBar.vue';
import ComposeLegend from '~/components/practice/ComposeLegend.vue';
import DiffFeedback, { type DiffOutcome } from '~/components/practice/DiffFeedback.vue';
import GradeBar, { type GradeRating } from '~/components/practice/GradeBar.vue';
import LoadoutCard from '~/components/practice/LoadoutCard.vue';
import StudyCardShell from '~/components/practice/StudyCardShell.vue';
import CompetenceBadge, { type CompetenceLevel } from '~/components/ui/CompetenceBadge.vue';
import ShortcutKbd from '~/components/ui/ShortcutKbd.vue';
import type { SyncBadgeState } from '~/components/ui/SyncStatusBadge.vue';
import SyncStatusBadge from '~/components/ui/SyncStatusBadge.vue';
import {
  DEFAULT_FSRS_PREVIEWS,
  FALLBACK_STUDY_CARD,
  FRENCH_ACCENT_CHARS,
  MOCK_COURSE_UNIT,
  MOCK_INITIAL_NOTES,
  MOCK_LESSON,
  MOCK_LOADOUTS,
  MOCK_STUDY_CARDS,
  MOCK_THEORY_BLOCKS,
  MOCK_THEORY_CHAPTER,
  MOCK_THEORY_TITLE,
} from '~/lib/mock-french-a1';

const runtimeConfig = typeof useRuntimeConfig === 'function' ? useRuntimeConfig() : null;
const isPreviewEnabled =
  import.meta.dev ||
  import.meta.env?.DEV === true ||
  runtimeConfig?.public?.enableUiPreview === true;

if (!isPreviewEnabled && typeof createError === 'function') {
  throw createError({ statusCode: 404, statusMessage: 'Not Found' });
}

export type PreviewScreenId = '01' | '02' | '03' | '04';

const SCREEN_TABS: ReadonlyArray<{ id: PreviewScreenId; label: string }> = [
  { id: '01', label: '01 · Loadouts' },
  { id: '02', label: '02 · Study Session' },
  { id: '03', label: '03 · Theory & Notes' },
  { id: '04', label: '04 · Course Reader' },
];

const SCREEN_STATES: Readonly<Record<PreviewScreenId, ReadonlyArray<string>>> = {
  '01': [
    'ready_with_due',
    'loading',
    'empty_no_decks',
    'all_caught_up',
    'offline_cached',
    'sync_error',
  ],
  '02': [
    'prompt_typed',
    'prompt_flashcard',
    'revealed_flashcard',
    'feedback_exact',
    'feedback_accent_warning',
    'feedback_close_or_wrong',
    'requeued_learning',
    'session_complete',
    'loading',
  ],
  '03': [
    'theory_with_deep_anchor',
    'loading_theory',
    'card_without_course_theory',
    'editing_side_note',
    'orphaned_note_fallback',
    'closed',
  ],
  '04': [
    'lesson_in_progress',
    'loading',
    'exercise_hint_prompt',
    'lesson_ready_to_complete',
    'competence_demonstrated',
    'public_ssr_preview',
  ],
};

const activeScreen = ref<PreviewScreenId>('02');
const activeState = ref<string>('prompt_typed');

const availableStates = computed(() => SCREEN_STATES[activeScreen.value]);

function selectScreen(screen: PreviewScreenId): void {
  activeScreen.value = screen;
  const firstState = SCREEN_STATES[screen][0];
  if (firstState) {
    applyStatePreset(screen, firstState);
  }
}

// Sync & compose state
const syncState = ref<SyncBadgeState>({ status: 'synced' });
const composeEnabled = ref(true);
const frenchMapping = createMapping(BUILTIN_MAPPINGS.fr ?? {});
const composePairs = computed(() => frenchMapping.pairs().slice(0, 8));

// Study session state (Screen 02 & 03)
const cardIndex = ref(0);
const typedInput = ref('');
const typedInputRef = ref<HTMLInputElement | null>(null);
const flashcardRevealed = ref(false);
const diffOutcome = ref<DiffOutcome | null>(null);
const suggestedRating = ref<GradeRating | null>(null);
const completedCount = ref(2);
const remainingCount = ref(12);
const isRequeued = ref(false);

const currentCard = computed(() => MOCK_STUDY_CARDS[cardIndex.value] ?? FALLBACK_STUDY_CARD);

// Theory & side notes state (Screen 03)
const theoryOpen = ref(false);
const theoryLoading = ref(false);
const highlightedAnchorId = ref<string | null>('spelling-ger');
const editingNoteAnchorId = ref<string | null>(null);
const notes = ref<PersonalNoteItem[]>([...MOCK_INITIAL_NOTES]);

// Course reader state (Screen 04)
const activeWordChip = ref<{ surface: string; gloss: string; ipa: string } | null>(null);
const exerciseAnswers = ref<Record<string, string>>({});
const exerciseAttempts = ref<Record<string, 'unattempted' | 'hint' | 'passed'>>({
  'ex-1': 'unattempted',
  'ex-2': 'unattempted',
});
const lessonCompetence = ref<CompetenceLevel>('covered');

function applyStatePreset(screen: PreviewScreenId, state: string): void {
  activeState.value = state;
  if (screen === '01') {
    if (state === 'offline_cached') {
      syncState.value = { status: 'offline', pendingCount: 3 };
    } else if (state === 'sync_error') {
      syncState.value = { status: 'error', pendingCount: 2, message: 'Network timeout' };
    } else {
      syncState.value = { status: 'synced' };
    }
    return;
  }

  if (screen === '02') {
    theoryOpen.value = false;
    isRequeued.value = state === 'requeued_learning';
    if (state === 'prompt_flashcard') {
      cardIndex.value = 2;
      flashcardRevealed.value = false;
      diffOutcome.value = null;
    } else if (state === 'revealed_flashcard') {
      cardIndex.value = 2;
      flashcardRevealed.value = true;
      diffOutcome.value = null;
    } else if (state === 'prompt_typed') {
      cardIndex.value = 0;
      typedInput.value = '';
      diffOutcome.value = null;
      suggestedRating.value = null;
    } else if (state === 'feedback_exact') {
      cardIndex.value = 0;
      typedInput.value = 'nous mangeons';
      diffOutcome.value = 'exact';
      suggestedRating.value = 3;
    } else if (state === 'feedback_accent_warning') {
      cardIndex.value = 1;
      typedInput.value = 'cafe';
      diffOutcome.value = 'accent_mismatch';
      suggestedRating.value = 3;
    } else if (state === 'feedback_close_or_wrong') {
      cardIndex.value = 0;
      typedInput.value = 'nous mangons';
      diffOutcome.value = 'close';
      suggestedRating.value = 2;
    } else if (state === 'requeued_learning') {
      cardIndex.value = 0;
      typedInput.value = '';
      diffOutcome.value = null;
    }
    return;
  }

  if (screen === '03') {
    theoryOpen.value = state !== 'closed';
    theoryLoading.value = state === 'loading_theory';
    highlightedAnchorId.value = state === 'theory_with_deep_anchor' ? 'spelling-ger' : null;
    editingNoteAnchorId.value = state === 'editing_side_note' ? 'spelling-ger' : null;
    return;
  }

  if (screen === '04') {
    if (state === 'exercise_hint_prompt') {
      exerciseAnswers.value['ex-1'] = 'nous mangons';
      exerciseAttempts.value['ex-1'] = 'hint';
      lessonCompetence.value = 'covered';
    } else if (state === 'lesson_ready_to_complete') {
      exerciseAttempts.value = { 'ex-1': 'passed', 'ex-2': 'passed' };
      lessonCompetence.value = 'covered';
    } else if (state === 'competence_demonstrated') {
      exerciseAttempts.value = { 'ex-1': 'passed', 'ex-2': 'passed' };
      lessonCompetence.value = 'demonstrated';
    } else {
      exerciseAttempts.value = { 'ex-1': 'unattempted', 'ex-2': 'unattempted' };
      lessonCompetence.value = 'covered';
    }
  }
}

watch(activeState, (nextState) => {
  applyStatePreset(activeScreen.value, nextState);
});

function stripDiacritics(value: string): string {
  return value.normalize('NFD').replace(/\p{Diacritic}/gu, '');
}

function handleTypedInput(event: Event): void {
  const target = event.target as HTMLInputElement;
  if (!composeEnabled.value) {
    typedInput.value = target.value;
    return;
  }
  const cursorUtf16 = target.selectionStart ?? target.value.length;
  const cursorCodepoints = Array.from(target.value.slice(0, cursorUtf16)).length;
  const result = frenchMapping.applyAt(target.value, cursorCodepoints);
  typedInput.value = result.text;
  if (result.text !== target.value) {
    target.value = result.text;
    const nextUtf16 = Array.from(result.text).slice(0, result.cursor).join('').length;
    target.setSelectionRange(nextUtf16, nextUtf16);
  }
}

function insertAccentChar(char: string): void {
  const el = typedInputRef.value;
  if (!el) {
    typedInput.value += char;
    return;
  }
  const start = el.selectionStart ?? typedInput.value.length;
  const end = el.selectionEnd ?? typedInput.value.length;
  typedInput.value = `${typedInput.value.slice(0, start)}${char}${typedInput.value.slice(end)}`;
  const nextPos = start + char.length;
  requestAnimationFrame(() => {
    el.focus();
    el.setSelectionRange(nextPos, nextPos);
  });
}

function checkTypedAnswer(): void {
  const actual = typedInput.value.trim().toLowerCase();
  const expected = currentCard.value.expectedAnswer.toLowerCase();
  if (
    actual === expected ||
    currentCard.value.acceptedSynonyms.some((s) => s.toLowerCase() === actual)
  ) {
    diffOutcome.value = 'exact';
    suggestedRating.value = 3;
    activeState.value = 'feedback_exact';
  } else if (stripDiacritics(actual) === stripDiacritics(expected)) {
    diffOutcome.value = 'accent_mismatch';
    suggestedRating.value = 3;
    activeState.value = 'feedback_accent_warning';
  } else if (actual.length >= Math.floor(expected.length * 0.6)) {
    diffOutcome.value = 'close';
    suggestedRating.value = 2;
    activeState.value = 'feedback_close_or_wrong';
  } else {
    diffOutcome.value = 'incorrect';
    suggestedRating.value = 1;
    activeState.value = 'feedback_close_or_wrong';
  }
}

function handleGrade(rating: GradeRating): void {
  completedCount.value += 1;
  if (rating === 1) {
    isRequeued.value = true;
  } else {
    remainingCount.value = Math.max(0, remainingCount.value - 1);
    isRequeued.value = false;
  }
  cardIndex.value = (cardIndex.value + 1) % MOCK_STUDY_CARDS.length;
  const nextCard = MOCK_STUDY_CARDS[cardIndex.value];
  typedInput.value = '';
  diffOutcome.value = null;
  suggestedRating.value = null;
  flashcardRevealed.value = false;
  activeState.value =
    nextCard?.skillTemplate === 'receptive_recall' ? 'prompt_flashcard' : 'prompt_typed';
}

function handleSaveNote(payload: { anchorId: string; content: string; noteId?: string }): void {
  if (payload.noteId) {
    notes.value = notes.value.map((n) =>
      n.id === payload.noteId ? { ...n, content: payload.content } : n,
    );
  } else {
    notes.value = [
      ...notes.value,
      { id: `note-${Date.now()}`, anchorId: payload.anchorId, content: payload.content },
    ];
  }
  editingNoteAnchorId.value = null;
}

function handleDeleteNote(noteId: string): void {
  notes.value = notes.value.filter((n) => n.id !== noteId);
}

function handleFlushSync(): void {
  syncState.value = { status: 'synced' };
}

function checkLessonExercise(exerciseId: string, expectedAnswer: string): void {
  const attempt = (exerciseAnswers.value[exerciseId] ?? '').trim().toLowerCase();
  if (attempt === expectedAnswer.toLowerCase()) {
    exerciseAttempts.value = { ...exerciseAttempts.value, [exerciseId]: 'passed' };
  } else {
    exerciseAttempts.value = { ...exerciseAttempts.value, [exerciseId]: 'hint' };
  }
}

function isInputFocused(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  return (
    target.tagName === 'INPUT' ||
    target.tagName === 'TEXTAREA' ||
    target.isContentEditable ||
    target.closest('.ProseMirror') !== null
  );
}

function handleGlobalKeydown(event: KeyboardEvent): void {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'p') {
    event.preventDefault();
    composeEnabled.value = !composeEnabled.value;
    return;
  }
  if ((event.ctrlKey || event.metaKey) && event.key === '/') {
    event.preventDefault();
    theoryOpen.value = !theoryOpen.value;
    return;
  }
  if (event.key === 'Escape') {
    if (theoryOpen.value) {
      theoryOpen.value = false;
    } else if (activeScreen.value === '02') {
      selectScreen('01');
    }
    return;
  }

  if (isInputFocused(event.target)) {
    return;
  }

  if (activeScreen.value === '02' || activeScreen.value === '03') {
    if (
      currentCard.value.skillTemplate === 'receptive_recall' &&
      !flashcardRevealed.value &&
      (event.key === ' ' || event.key === 'Enter')
    ) {
      event.preventDefault();
      flashcardRevealed.value = true;
      activeState.value = 'revealed_flashcard';
      return;
    }

    const gradeKeyMap: Record<string, GradeRating> = {
      '1': 1,
      a: 1,
      '2': 2,
      h: 2,
      '3': 3,
      g: 3,
      '4': 4,
      e: 4,
    };
    const mappedRating = gradeKeyMap[event.key.toLowerCase()];
    if (mappedRating && (flashcardRevealed.value || diffOutcome.value !== null)) {
      event.preventDefault();
      handleGrade(mappedRating);
      return;
    }

    if (event.key === 'Enter' && diffOutcome.value !== null && suggestedRating.value !== null) {
      event.preventDefault();
      handleGrade(suggestedRating.value);
    }
  }
}

onMounted(() => {
  window.addEventListener('keydown', handleGlobalKeydown);
});

onBeforeUnmount(() => {
  window.removeEventListener('keydown', handleGlobalKeydown);
});
</script>

<template>
  <div class="min-h-dvh bg-surface-canvas text-zinc-900 dark:text-zinc-100">
    <!-- Top Dev Preview Switcher Bar -->
    <header class="sticky top-0 z-30 border-b border-zinc-200/80 bg-surface-card/95 px-4 py-3 backdrop-blur dark:border-zinc-800/80">
      <div class="mx-auto flex max-w-6xl flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div class="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Preview screens">
          <button
            v-for="tab in SCREEN_TABS"
            :key="tab.id"
            type="button"
            role="tab"
            :aria-selected="activeScreen === tab.id"
            class="inline-flex min-h-11 items-center rounded-lg px-3 text-xs font-semibold transition-colors"
            :class="
              activeScreen === tab.id
                ? 'bg-accent-primary text-white dark:text-zinc-950'
                : 'bg-surface-subtle text-zinc-700 hover:bg-zinc-200/70 dark:text-zinc-300 dark:hover:bg-zinc-800'
            "
            @click="selectScreen(tab.id)"
          >
            {{ tab.label }}
          </button>
        </div>

        <div class="flex items-center gap-2">
          <label for="preview-state-select" class="text-xs font-medium text-zinc-500 dark:text-zinc-400">
            State:
          </label>
          <select
            id="preview-state-select"
            v-model="activeState"
            class="min-h-11 rounded-lg border border-zinc-300 bg-surface-card px-3 text-base sm:text-xs font-medium text-zinc-900 dark:border-zinc-700 dark:text-zinc-100"
          >
            <option v-for="st in availableStates" :key="st" :value="st">
              {{ st }}
            </option>
          </select>
        </div>
      </div>
    </header>

    <main class="mx-auto max-w-6xl px-4 py-6 sm:px-6">
      <!-- SCREEN 01: Loadout Selector -->
      <section v-if="activeScreen === '01'" aria-label="Loadout selector preview" class="space-y-6">
        <div class="flex items-center justify-between gap-3">
          <h1 class="text-xl font-semibold tracking-tight">Today's Study</h1>
          <SyncStatusBadge :state="syncState" @flush="handleFlushSync" />
        </div>

        <div v-if="activeState === 'loading'" class="space-y-4" aria-busy="true">
          <div class="h-40 animate-pulse rounded-2xl bg-zinc-200 dark:bg-zinc-800" />
          <div class="grid gap-4 md:grid-cols-2">
            <div class="h-32 animate-pulse rounded-xl bg-zinc-200 dark:bg-zinc-800" />
            <div class="h-32 animate-pulse rounded-xl bg-zinc-200 dark:bg-zinc-800" />
          </div>
        </div>

        <div
          v-else-if="activeState === 'empty_no_decks'"
          class="rounded-2xl border border-zinc-200/80 bg-surface-card p-6 text-center space-y-4 dark:border-zinc-800"
        >
          <h2 class="text-lg font-semibold">Welcome to Qrim</h2>
          <p class="mx-auto max-w-md text-sm text-zinc-600 dark:text-zinc-400">
            Start with the French A1 pilot course or import your own deck.
          </p>
          <div class="flex flex-wrap justify-center gap-3">
            <button
              type="button"
              class="inline-flex min-h-11 items-center rounded-xl bg-accent-primary px-5 text-sm font-semibold text-white dark:text-zinc-950"
              @click="selectScreen('04')"
            >
              Start Pilot French A1 Course
            </button>
            <button
              type="button"
              class="inline-flex min-h-11 items-center rounded-xl border border-zinc-300 bg-surface-card px-5 text-sm font-medium dark:border-zinc-700"
            >
              Import / Create Your First Deck
            </button>
          </div>
        </div>

        <div
          v-else-if="activeState === 'all_caught_up'"
          class="rounded-2xl border border-zinc-200/80 bg-surface-card p-6 space-y-3 dark:border-zinc-800"
        >
          <h2 class="text-lg font-semibold">You're caught up for today.</h2>
          <p class="text-sm text-zinc-600 dark:text-zinc-400">
            No scheduled reviews remain. You can read the next course lesson or practice a custom loadout.
          </p>
          <div class="flex flex-wrap gap-3 pt-1">
            <button
              type="button"
              class="inline-flex min-h-11 items-center rounded-xl border border-zinc-300 px-4 text-sm font-medium dark:border-zinc-700"
              @click="selectScreen('04')"
            >
              Read Next Course Lesson
            </button>
          </div>
        </div>

        <template v-else>
          <div class="rounded-2xl border border-zinc-200/80 bg-surface-card p-6 shadow-xs space-y-4 dark:border-zinc-800">
            <div class="flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <p class="text-xs font-semibold uppercase tracking-wide text-accent-primary">Daily Queue</p>
                <h2 class="text-2xl font-semibold tracking-tight">18 Reviews · 5 New</h2>
              </div>
              <span class="text-xs text-zinc-500 dark:text-zinc-400">French A1</span>
            </div>

            <button
              type="button"
              class="inline-flex min-h-12 w-full sm:w-auto items-center justify-center gap-2 rounded-xl bg-accent-primary px-6 text-base font-semibold text-white transition-opacity hover:opacity-90 dark:text-zinc-950"
              @click="selectScreen('02')"
            >
              <span>Start Today's Session</span>
              <ShortcutKbd keys="Enter" />
            </button>
          </div>

          <div class="space-y-3">
            <h2 class="text-sm font-semibold uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
              Pinned Loadouts
            </h2>
            <div class="grid gap-4 md:grid-cols-2">
              <LoadoutCard
                v-for="(loadout, idx) in MOCK_LOADOUTS"
                :key="loadout.id"
                :id="loadout.id"
                :title="loadout.title"
                :language-code="loadout.languageCode"
                :modes="loadout.modes"
                :due-review-count="loadout.dueReviewCount"
                :due-new-count="loadout.dueNewCount"
                :shortcut-number="idx + 1"
                @study="selectScreen('02')"
              />
            </div>
          </div>
        </template>
      </section>

      <!-- SCREEN 02 & 03: Study Session + Theory Split-Pane -->
      <section
        v-else-if="activeScreen === '02' || activeScreen === '03'"
        aria-label="Study session preview"
        class="flex flex-col lg:flex-row overflow-hidden rounded-2xl"
      >
        <div class="min-w-0 flex-1">
          <StudyCardShell
            title="Morning French Verbs — Typed"
            :remaining-count="remainingCount"
            :completed-count="completedCount"
            :has-theory-or-notes="true"
            :theory-open="theoryOpen"
            :sync-state="syncState"
            @exit="selectScreen('01')"
            @toggle-theory="theoryOpen = !theoryOpen"
            @flush-sync="handleFlushSync"
          >
            <div v-if="activeState === 'loading'" class="space-y-4 py-8" aria-busy="true">
              <div class="mx-auto h-6 w-24 animate-pulse rounded-full bg-zinc-200 dark:bg-zinc-800" />
              <div class="mx-auto h-10 w-64 animate-pulse rounded bg-zinc-200 dark:bg-zinc-800" />
            </div>

            <div v-else-if="activeState === 'session_complete'" class="space-y-4 py-8 text-center">
              <h2 class="text-2xl font-semibold tracking-tight">Session complete</h2>
              <p class="text-sm text-zinc-600 dark:text-zinc-400">
                {{ completedCount }} cards reviewed · 92% accuracy · Synced
              </p>
              <button
                type="button"
                class="inline-flex min-h-11 items-center gap-2 rounded-xl bg-accent-primary px-5 text-sm font-semibold text-white dark:text-zinc-950"
                @click="selectScreen('01')"
              >
                <span>Back to Today</span>
                <ShortcutKbd keys="Enter" />
              </button>
            </div>

            <div v-else class="space-y-5">
              <div class="flex flex-wrap items-center justify-center gap-1.5">
                <span
                  v-for="facet in currentCard.facets"
                  :key="facet"
                  class="rounded-full bg-zinc-100 px-2.5 py-0.5 text-xs font-medium text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300"
                >
                  {{ facet }}
                </span>
                <span
                  v-if="isRequeued"
                  class="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-medium text-amber-800 dark:bg-amber-950/50 dark:text-amber-200"
                >
                  Re-visiting
                </span>
              </div>

              <div class="space-y-1 text-center">
                <p class="font-reading text-2xl sm:text-3xl font-semibold leading-relaxed text-zinc-900 dark:text-zinc-100">
                  {{ currentCard.prompt }}
                </p>
                <p class="text-xs text-zinc-500 dark:text-zinc-400">
                  {{ currentCard.promptSublabel }}
                </p>
              </div>

              <!-- Flashcard Revealed Answer -->
              <div
                v-if="currentCard.skillTemplate === 'receptive_recall' && flashcardRevealed"
                class="space-y-2 rounded-xl border border-zinc-200/80 bg-surface-card p-4 text-center dark:border-zinc-800"
              >
                <p class="text-xl font-semibold text-accent-primary">
                  {{ currentCard.expectedAnswer }}
                </p>
                <p v-if="currentCard.example" class="text-sm text-zinc-600 dark:text-zinc-400">
                  {{ currentCard.example.fr }} — {{ currentCard.example.en }}
                </p>
              </div>

              <!-- Typed Quiz Input -->
              <div v-if="currentCard.skillTemplate === 'productive_typed'" class="space-y-3">
                <ComposeLegend
                  :enabled="composeEnabled"
                  :pairs="composePairs"
                  @toggle="composeEnabled = !composeEnabled"
                />

                <form class="space-y-3" @submit.prevent="checkTypedAnswer">
                  <input
                    ref="typedInputRef"
                    :value="typedInput"
                    type="text"
                    autocomplete="off"
                    autocapitalize="off"
                    spellcheck="false"
                    placeholder="Type in French..."
                    class="w-full min-h-12 rounded-xl border border-zinc-300 bg-surface-card px-4 py-2.5 text-base font-medium text-zinc-900 focus:border-accent-primary focus:outline-none dark:border-zinc-700 dark:text-zinc-100"
                    @input="handleTypedInput"
                  />

                  <AccentScriptBar :characters="FRENCH_ACCENT_CHARS" @insert="insertAccentChar" />

                  <div v-if="diffOutcome === null" class="flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      class="inline-flex min-h-11 items-center rounded-lg px-3 text-xs font-medium text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
                      @click="cardIndex = 2; activeState = 'prompt_flashcard'"
                    >
                      Switch to Flip Card
                    </button>
                    <button
                      type="submit"
                      class="inline-flex min-h-11 items-center gap-2 rounded-xl bg-accent-primary px-5 text-sm font-semibold text-white hover:opacity-90 dark:text-zinc-950"
                    >
                      <span>Check Answer</span>
                      <ShortcutKbd keys="Enter" />
                    </button>
                  </div>
                </form>

                <DiffFeedback
                  v-if="diffOutcome !== null"
                  :outcome="diffOutcome"
                  :user-answer="typedInput"
                  :expected-answer="currentCard.expectedAnswer"
                  :accepted-synonyms="currentCard.acceptedSynonyms"
                  @continue="handleGrade(suggestedRating ?? 3)"
                />
              </div>
            </div>

            <template #dock>
              <button
                v-if="currentCard.skillTemplate === 'receptive_recall' && !flashcardRevealed"
                type="button"
                class="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-accent-primary px-6 text-base font-semibold text-white hover:opacity-90 dark:text-zinc-950"
                @click="flashcardRevealed = true; activeState = 'revealed_flashcard'"
              >
                <span>Show Answer</span>
                <ShortcutKbd keys="Space" />
              </button>

              <GradeBar
                v-else-if="flashcardRevealed || diffOutcome !== null"
                :previews="DEFAULT_FSRS_PREVIEWS"
                :suggested-rating="suggestedRating"
                @grade="handleGrade"
              />
            </template>
          </StudyCardShell>
        </div>

        <TheorySplitPane
          :open="theoryOpen"
          :loading="theoryLoading"
          :title="activeState === 'card_without_course_theory' ? 'Card Notes & Lexicon' : MOCK_THEORY_TITLE"
          :chapter-title="MOCK_THEORY_CHAPTER"
          :blocks="
            activeState === 'card_without_course_theory'
              ? [{ id: 'card-lexicon', heading: 'Lexicon Sense', body: 'café (m.) — coffee. Plural: cafés.' }]
              : MOCK_THEORY_BLOCKS
          "
          :highlighted-anchor-id="highlightedAnchorId"
          :notes="notes"
          :practice-count="4"
          :editing-note-anchor-id="editingNoteAnchorId"
          @close="theoryOpen = false"
          @open-chapter="selectScreen('04')"
          @practice-rule="theoryOpen = false; selectScreen('02')"
          @save-note="handleSaveNote"
          @delete-note="handleDeleteNote"
          @start-edit-note="(anchorId) => { editingNoteAnchorId = anchorId; }"
          @cancel-edit-note="editingNoteAnchorId = null"
        />
      </section>

      <!-- SCREEN 04: Course & Chapter Reader -->
      <section v-else-if="activeScreen === '04'" aria-label="Course reader preview" class="space-y-6">
        <div class="rounded-2xl border border-zinc-200/80 bg-surface-card p-5 space-y-3 dark:border-zinc-800">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <span class="font-mono text-xs uppercase text-zinc-500">{{ MOCK_COURSE_UNIT.variety }}</span>
            <CompetenceBadge :level="lessonCompetence" />
          </div>
          <h1 class="text-2xl font-semibold tracking-tight">{{ MOCK_LESSON.title }}</h1>
          <p class="text-sm text-zinc-600 dark:text-zinc-400">
            {{ MOCK_LESSON.cefrCanDo }}
          </p>
        </div>

        <div v-if="activeState === 'loading'" class="max-w-2xl space-y-3" aria-busy="true">
          <div class="h-6 w-1/2 animate-pulse rounded bg-zinc-200 dark:bg-zinc-800" />
          <div class="h-24 w-full animate-pulse rounded bg-zinc-200 dark:bg-zinc-800" />
        </div>

        <div v-else class="max-w-2xl space-y-6">
          <article
            v-for="para in MOCK_LESSON.paragraphs"
            :key="para.id"
            class="space-y-3 rounded-xl border border-zinc-200/70 bg-surface-card p-4 dark:border-zinc-800"
          >
            <p class="font-reading text-lg leading-relaxed text-zinc-800 dark:text-zinc-200">
              {{ para.text }}
            </p>

            <div v-if="para.wordChips" class="flex flex-wrap gap-2">
              <button
                v-for="chip in para.wordChips"
                :key="chip.surface"
                type="button"
                class="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-zinc-200 bg-surface-subtle px-3 text-sm font-medium hover:border-accent-primary dark:border-zinc-700"
                @click="activeWordChip = activeWordChip?.surface === chip.surface ? null : chip"
              >
                <span>{{ chip.surface }}</span>
                <span class="font-mono text-xs text-zinc-500">{{ chip.ipa }}</span>
              </button>
            </div>

            <div
              v-if="activeWordChip && para.wordChips?.some((c) => c.surface === activeWordChip?.surface)"
              class="rounded-lg border border-teal-200 bg-teal-50/60 p-3 text-sm dark:border-teal-800 dark:bg-teal-950/30"
            >
              <span class="font-semibold">{{ activeWordChip.surface }}</span>
              <span class="mx-1.5 text-zinc-400">·</span>
              <span>{{ activeWordChip.gloss }}</span>
            </div>

            <div v-if="para.theoryLink" class="flex flex-wrap gap-2">
              <button
                type="button"
                class="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-teal-600/40 bg-teal-50/60 px-3 text-xs font-semibold text-accent-primary dark:bg-teal-950/40"
                @click="selectScreen('03'); theoryOpen = true"
              >
                <span>{{ para.theoryLink.label }}</span>
                <ShortcutKbd :keys="['Ctrl', '/']" />
              </button>
            </div>
          </article>

          <SideNoteCard
            anchor-id="ger-rule-mention"
            content="Remember: -ger keeps 'e' before -ons!"
            @save="handleSaveNote"
          />

          <div class="space-y-4">
            <h2 class="text-sm font-semibold uppercase tracking-wide text-zinc-500">Inline Exercises</h2>
            <div
              v-for="ex in MOCK_LESSON.exercises"
              :key="ex.id"
              class="space-y-3 rounded-xl border border-zinc-200/80 bg-surface-card p-4 dark:border-zinc-800"
            >
              <p class="text-sm font-medium">{{ ex.prompt }}</p>
              <div class="flex flex-col sm:flex-row gap-2">
                <input
                  v-model="exerciseAnswers[ex.id]"
                  type="text"
                  placeholder="Type your answer..."
                  class="min-h-11 flex-1 rounded-lg border border-zinc-300 bg-surface-canvas px-3 text-base text-zinc-900 focus:border-accent-primary focus:outline-none dark:border-zinc-700 dark:text-zinc-100"
                />
                <button
                  type="button"
                  class="inline-flex min-h-11 items-center justify-center rounded-lg bg-accent-primary px-4 text-sm font-semibold text-white dark:text-zinc-950"
                  @click="checkLessonExercise(ex.id, ex.expectedAnswer)"
                >
                  Check
                </button>
              </div>
              <p
                v-if="exerciseAttempts[ex.id] === 'hint'"
                class="rounded-lg border border-amber-300 bg-amber-50/70 p-2.5 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-200"
              >
                Hint: {{ ex.hint }}
              </p>
              <p
                v-else-if="exerciseAttempts[ex.id] === 'passed'"
                class="text-xs font-semibold text-grade-good"
              >
                Correct ✓
              </p>
            </div>
          </div>

          <div class="pt-2">
            <button
              v-if="activeState === 'public_ssr_preview'"
              type="button"
              class="inline-flex min-h-12 w-full items-center justify-center rounded-xl bg-accent-primary px-6 text-sm font-semibold text-white dark:text-zinc-950"
            >
              Sign in to save progress & notes
            </button>
            <button
              v-else
              type="button"
              class="inline-flex min-h-12 w-full items-center justify-center rounded-xl bg-accent-primary px-6 text-sm font-semibold text-white dark:text-zinc-950"
              @click="lessonCompetence = 'covered'; activeState = 'lesson_ready_to_complete'"
            >
              Complete Lesson & Add 2 Cards to SRS
            </button>
          </div>
        </div>
      </section>
    </main>
  </div>
</template>
