<script setup lang="ts">
import { type LoadoutDueCard, type TypedAnswerGradeResult, gradeTypedAnswer } from '@qrim/shared';
import { computed, nextTick, onMounted, ref, watch } from 'vue';
import { useInputMapping } from '~/composables/use-input-mapping';
import { useWorkspaceStore } from '~/stores/workspace';
import ShortcutKbd from '../ui/ShortcutKbd.vue';
import AccentScriptBar from './AccentScriptBar.vue';
import ComposeLegend from './ComposeLegend.vue';
import DiffFeedback from './DiffFeedback.vue';
import GradeBar, { type GradeRating } from './GradeBar.vue';
import { buildGradePreviews } from './grade-previews';

const LANGUAGE_LABELS: Readonly<Record<string, string>> = {
  fr: 'French',
  es: 'Spanish',
  de: 'German',
  it: 'Italian',
  pt: 'Portuguese',
  ga: 'Irish',
  cy: 'Welsh',
  pl: 'Polish',
  tr: 'Turkish',
  sv: 'Swedish',
  no: 'Norwegian',
  da: 'Danish',
  nl: 'Dutch',
  eo: 'Esperanto',
};

const props = withDefaults(
  defineProps<{
    card: LoadoutDueCard;
    isRequeued?: boolean;
    disabled?: boolean;
    showGradeBar?: boolean;
    noteHint?: string;
  }>(),
  {
    isRequeued: false,
    disabled: false,
    showGradeBar: true,
  },
);

const emit = defineEmits<{
  checked: [result: TypedAnswerGradeResult, userAnswer: string];
  confirm: [rating: GradeRating, payload: { answerGiven: string; correct: boolean }];
  switchToFlip: [];
}>();

const workspaceStore = useWorkspaceStore();
const { legendPairs, accentCharacters, hasComposeRules, applyAt, insertAtCaret } = useInputMapping(
  () => props.card.content.languageCode,
);

const inputRef = ref<HTMLInputElement | null>(null);
const typedInput = ref('');
const submittedAnswer = ref('');
const gradeResult = ref<TypedAnswerGradeResult | null>(null);

const isL2ToL1 = computed(() => props.card.direction === 'l2_to_l1');

const promptText = computed(() =>
  isL2ToL1.value ? props.card.content.front : props.card.content.back,
);

const expectedAnswer = computed(() =>
  isL2ToL1.value ? props.card.content.back : props.card.content.front,
);

const languageLabel = computed(() => {
  const code = props.card.content.languageCode.trim().toLowerCase();
  const base = code.split('-')[0] ?? code;
  return LANGUAGE_LABELS[code] ?? LANGUAGE_LABELS[base] ?? code.toUpperCase();
});

const promptLabel = computed(() =>
  isL2ToL1.value ? 'Type meaning' : `Type in ${languageLabel.value}`,
);

const placeholderText = computed(() =>
  isL2ToL1.value ? 'Type your answer...' : `Type in ${languageLabel.value}...`,
);

const facetPills = computed(() => {
  const facets = props.card.content.facets;
  const pills: string[] = [];
  if (facets.pos) {
    pills.push(facets.pos);
  }
  if (facets.cefr) {
    pills.push(facets.cefr);
  }
  for (const topic of facets.topics.slice(0, 2)) {
    pills.push(topic);
  }
  for (const grammar of facets.grammar.slice(0, 2)) {
    pills.push(grammar);
  }
  for (const tag of facets.userTags.slice(0, 2)) {
    pills.push(tag);
  }
  return pills;
});

const gradePreviews = computed(() => buildGradePreviews(props.card.preview));

const isStrictAccent = computed(() => workspaceStore.accentMode === 'strict');

function focusInputIfDesktop(): void {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return;
  }
  if (window.matchMedia('(pointer: fine)').matches) {
    inputRef.value?.focus();
  }
}

onMounted(() => {
  focusInputIfDesktop();
});

watch(
  () => props.card.id,
  () => {
    typedInput.value = '';
    submittedAnswer.value = '';
    gradeResult.value = null;
    void nextTick(() => {
      focusInputIfDesktop();
    });
  },
);

function handleInput(event: Event): void {
  if (gradeResult.value !== null) {
    return;
  }
  const target = event.target as HTMLInputElement;
  if (!workspaceStore.composeEnabled || !hasComposeRules.value) {
    typedInput.value = target.value;
    return;
  }
  const cursorUtf16 = target.selectionStart ?? target.value.length;
  const next = applyAt(target.value, cursorUtf16);
  typedInput.value = next.text;
  if (next.changed) {
    target.value = next.text;
    if (typeof target.setSelectionRange === 'function') {
      target.setSelectionRange(next.cursor, next.cursor);
    }
  }
}

function handleInsertChar(char: string): void {
  if (gradeResult.value !== null) {
    return;
  }
  const el = inputRef.value;
  if (!el) {
    typedInput.value += char;
    return;
  }
  const start = el.selectionStart ?? typedInput.value.length;
  const end = el.selectionEnd ?? start;
  const next = insertAtCaret(typedInput.value, start, end, char);
  typedInput.value = next.text;
  void nextTick(() => {
    el.focus();
    if (typeof el.setSelectionRange === 'function') {
      el.setSelectionRange(next.cursor, next.cursor);
    }
  });
}

function toggleAccentMode(): void {
  workspaceStore.setAccentMode(isStrictAccent.value ? 'approximate' : 'strict');
}

function checkAnswer(): void {
  if (gradeResult.value !== null) {
    return;
  }
  const result = gradeTypedAnswer({
    userAnswer: typedInput.value,
    expectedAnswer: expectedAnswer.value,
    acceptedAnswers: props.card.content.acceptedAnswers,
    accentMode: workspaceStore.accentMode,
  });
  submittedAnswer.value = typedInput.value;
  gradeResult.value = result;
  // Blur so desktop `Enter` / `1-4` / `a,h,g,e` shortcuts fire immediately without being
  // swallowed by the editable-target guard, and mobile virtual keyboards dismiss cleanly.
  inputRef.value?.blur();
  emit('checked', result, typedInput.value);
}

function confirmGrade(rating: GradeRating): void {
  if (!gradeResult.value || props.disabled) {
    return;
  }
  const correct =
    gradeResult.value.outcome === 'exact' || gradeResult.value.outcome === 'accent_mismatch';
  emit('confirm', rating, {
    answerGiven: submittedAnswer.value,
    correct,
  });
}

function handleFormSubmit(): void {
  if (gradeResult.value !== null) {
    confirmGrade(gradeResult.value.suggestedRating);
    return;
  }
  checkAnswer();
}
</script>

<template>
  <article
    class="flex flex-col gap-5 rounded-2xl border border-zinc-200/80 bg-surface-card p-5 shadow-xs sm:p-6 dark:border-zinc-800/80"
  >
    <!-- Facet context pills & re-visiting indicator -->
    <div class="flex flex-wrap items-center justify-between gap-2">
      <div class="flex flex-wrap items-center gap-1.5">
        <span
          class="inline-flex items-center rounded-md border border-zinc-200 bg-surface-subtle px-2 py-0.5 font-mono text-xs font-medium uppercase text-zinc-600 dark:border-zinc-700 dark:text-zinc-300"
        >
          {{ card.content.languageCode }}
        </span>
        <span
          v-for="pill in facetPills"
          :key="pill"
          class="inline-flex items-center rounded-full bg-zinc-100 px-2.5 py-0.5 text-xs font-medium text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
        >
          {{ pill }}
        </span>
      </div>

      <span
        v-if="isRequeued"
        class="inline-flex items-center rounded-full border border-amber-500/40 bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-800 dark:bg-amber-950/40 dark:text-amber-200"
      >
        Re-visiting
      </span>
    </div>

    <!-- Prompt -->
    <div class="py-2 text-center">
      <p class="mb-2 text-xs font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
        {{ promptLabel }}
      </p>
      <p class="font-reading text-2xl font-medium leading-relaxed text-zinc-900 sm:text-3xl dark:text-zinc-50">
        {{ promptText }}
      </p>
    </div>

    <!-- Compose Legend & Input Controls -->
    <div class="space-y-3">
      <ComposeLegend
        v-if="hasComposeRules"
        :enabled="workspaceStore.composeEnabled"
        :pairs="legendPairs"
        @toggle="workspaceStore.toggleCompose()"
      />

      <form class="space-y-3" @submit.prevent="handleFormSubmit">
        <input
          ref="inputRef"
          :value="typedInput"
          :readonly="gradeResult !== null"
          type="text"
          autocomplete="off"
          autocapitalize="off"
          autocorrect="off"
          spellcheck="false"
          enterkeyhint="done"
          :aria-label="promptLabel"
          :placeholder="placeholderText"
          class="min-h-12 w-full rounded-xl border border-zinc-300 bg-surface-card px-4 py-2.5 text-base font-medium text-zinc-900 transition-colors focus:border-accent-primary focus:outline-none read-only:bg-surface-subtle sm:text-lg dark:border-zinc-700 dark:text-zinc-100"
          @input="handleInput"
        />

        <AccentScriptBar
          v-if="accentCharacters.length > 0 && gradeResult === null"
          :characters="accentCharacters"
          @insert="handleInsertChar"
        />

        <div
          v-if="gradeResult === null"
          class="flex flex-wrap items-center justify-between gap-2 pt-1"
        >
          <div class="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              class="inline-flex min-h-11 items-center rounded-lg px-3 text-xs font-medium text-zinc-600 transition-colors hover:bg-zinc-100 hover:text-zinc-900 focus-visible:outline-2 focus-visible:outline-accent-primary dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
              @click="emit('switchToFlip')"
            >
              Switch to Flip Card
            </button>

            <button
              type="button"
              :aria-pressed="isStrictAccent"
              class="inline-flex min-h-11 items-center rounded-lg px-2.5 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-accent-primary"
              :class="
                isStrictAccent
                  ? 'bg-amber-100/80 text-amber-900 dark:bg-amber-950/50 dark:text-amber-200'
                  : 'text-zinc-500 hover:bg-zinc-100 hover:text-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-200'
              "
              @click="toggleAccentMode"
            >
              Accents: {{ isStrictAccent ? 'Strict' : 'Approx' }}
            </button>
          </div>

          <button
            type="submit"
            class="inline-flex min-h-11 items-center gap-2 rounded-xl bg-accent-primary px-5 text-sm font-semibold text-white transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-primary dark:text-zinc-950"
          >
            <span>Check Answer</span>
            <ShortcutKbd keys="Enter" />
          </button>
        </div>
      </form>

      <DiffFeedback
        v-if="gradeResult !== null"
        :outcome="gradeResult.outcome"
        :user-answer="submittedAnswer"
        :expected-answer="gradeResult.matchedAnswer"
        :accepted-synonyms="gradeResult.acceptedSynonyms"
        :note-hint="noteHint"
        @continue="confirmGrade(gradeResult.suggestedRating)"
      />

      <GradeBar
        v-if="showGradeBar && gradeResult !== null"
        :previews="gradePreviews"
        :suggested-rating="gradeResult.suggestedRating"
        :disabled="disabled"
        @grade="confirmGrade"
      />
    </div>
  </article>
</template>
