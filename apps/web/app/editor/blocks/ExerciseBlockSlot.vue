<script setup lang="ts">
import type { ProseMirrorAttrValue } from '@qrim/markdown';
import {
  type CourseExerciseSpec,
  type TypedAnswerOutcome,
  gradeTypedAnswer,
  normalizeNfc,
} from '@qrim/shared';
import { computed, nextTick, ref, watch } from 'vue';
import AccentScriptBar from '~/components/practice/AccentScriptBar.vue';
import ComposeLegend from '~/components/practice/ComposeLegend.vue';
import DiffFeedback from '~/components/practice/DiffFeedback.vue';
import { useInputMapping } from '~/composables/use-input-mapping';
import {
  type ExerciseAttemptPayload,
  type TheoryRefPayload,
  extractExerciseSpec,
  parseInlinePromptSegments,
} from '../types';

type ClozePart =
  | { kind: 'text'; text: string }
  | { kind: 'blank'; index: number; expected: string };

const props = withDefaults(
  defineProps<{
    attrs: Readonly<Record<string, ProseMirrorAttrValue>> | undefined;
    blockId?: string;
    languageCode?: string;
  }>(),
  {
    languageCode: 'fr',
  },
);

const emit = defineEmits<{
  openTheory: [payload: TheoryRefPayload];
  attempt: [payload: ExerciseAttemptPayload];
}>();

const spec = computed<CourseExerciseSpec | null>(() => extractExerciseSpec(props.attrs));

const { legendPairs, accentCharacters, hasComposeRules, applyAt, insertAtCaret } = useInputMapping(
  () => props.languageCode,
);

const composeEnabled = ref(true);
const inputFocused = ref(false);
const typedInput = ref('');
const typedInputRef = ref<HTMLInputElement | null>(null);
const clozeValues = ref<string[]>([]);
const clozeActiveIndex = ref(0);
const clozeInputRefs = ref<Array<HTMLInputElement | null>>([]);
const selectedOptionIndex = ref<number | null>(null);
const selectedTokenIndices = ref<number[]>([]);

const attemptCount = ref(0);
const revealedAnswer = ref(false);
const checkedOutcome = ref<TypedAnswerOutcome | null>(null);
const checkedUserAnswer = ref('');
const checkedExpectedAnswer = ref('');
const checkedSynonyms = ref<ReadonlyArray<string>>([]);

const promptSegments = computed(() =>
  spec.value ? parseInlinePromptSegments(spec.value.prompt) : [],
);

const clozeParts = computed<ReadonlyArray<ClozePart>>(() => {
  if (!spec.value || spec.value.type !== 'cloze') {
    return [];
  }
  const parts: ClozePart[] = [];
  const pattern = /\{\{([^{}]+)\}\}/g;
  let lastIndex = 0;
  let blankIndex = 0;
  for (const match of spec.value.sentence.matchAll(pattern)) {
    const start = match.index ?? 0;
    const expected = (match[1] ?? '').trim();
    if (start > lastIndex) {
      parts.push({ kind: 'text', text: spec.value.sentence.slice(lastIndex, start) });
    }
    parts.push({ kind: 'blank', index: blankIndex, expected });
    blankIndex += 1;
    lastIndex = start + match[0].length;
  }
  if (lastIndex < spec.value.sentence.length) {
    parts.push({ kind: 'text', text: spec.value.sentence.slice(lastIndex) });
  }
  return parts;
});

const clozeBlanks = computed(() =>
  clozeParts.value.filter(
    (part): part is Extract<ClozePart, { kind: 'blank' }> => part.kind === 'blank',
  ),
);

watch(
  () => spec.value,
  () => {
    typedInput.value = '';
    clozeValues.value = clozeBlanks.value.map(() => '');
    clozeActiveIndex.value = 0;
    selectedOptionIndex.value = null;
    selectedTokenIndices.value = [];
    attemptCount.value = 0;
    revealedAnswer.value = false;
    checkedOutcome.value = null;
    checkedUserAnswer.value = '';
    checkedExpectedAnswer.value = '';
    checkedSynonyms.value = [];
  },
  { immediate: true },
);

const revealedHints = computed<ReadonlyArray<string>>(() => {
  if (!spec.value || attemptCount.value === 0) {
    return [];
  }
  const isWrong = checkedOutcome.value === 'incorrect' || checkedOutcome.value === 'close';
  if (!isWrong && !revealedAnswer.value) {
    return [];
  }
  return spec.value.hints.slice(0, attemptCount.value);
});

const hasRemainingHints = computed(() => {
  if (!spec.value) {
    return false;
  }
  return spec.value.hints.length > revealedHints.value.length;
});

const canRevealAnswer = computed(() => {
  if (!spec.value || revealedAnswer.value || checkedOutcome.value === 'exact') {
    return false;
  }
  return (
    attemptCount.value >= 1 &&
    (spec.value.hints.length === 0 || attemptCount.value >= 2 || !hasRemainingHints.value)
  );
});

const isPassed = computed(
  () => checkedOutcome.value === 'exact' || checkedOutcome.value === 'accent_mismatch',
);

const expectedAnswerText = computed(() => {
  if (!spec.value) {
    return '';
  }
  switch (spec.value.type) {
    case 'typed':
      return spec.value.expectedAnswer;
    case 'cloze':
      return clozeBlanks.value.map((blank) => blank.expected).join(' / ');
    case 'multiple_choice':
      return spec.value.options[spec.value.correctIndex] ?? '';
    case 'word_bank':
      return spec.value.answer.join(' ');
  }
});

const typeBadgeLabel = computed(() => {
  if (!spec.value) {
    return 'Exercise';
  }
  switch (spec.value.type) {
    case 'cloze':
      return 'Fill in the blank';
    case 'multiple_choice':
      return 'Multiple choice';
    case 'word_bank':
      return 'Build the phrase';
    case 'typed':
      return 'Typed response';
  }
});

const wordBankSelectedTokens = computed(() => {
  if (!spec.value || spec.value.type !== 'word_bank') {
    return [];
  }
  return selectedTokenIndices.value.map((tokenIdx) => ({
    tokenIdx,
    text: spec.value?.type === 'word_bank' ? (spec.value.tokens[tokenIdx] ?? '') : '',
  }));
});

function setClozeRef(el: unknown, index: number): void {
  if (el instanceof HTMLInputElement || el === null) {
    clozeInputRefs.value[index] = el;
  }
}

function handleOpenTheory(): void {
  if (!spec.value?.theoryRef) {
    return;
  }
  emit('openTheory', {
    label: 'Why?',
    ref: spec.value.theoryRef,
    attributes: {},
  });
}

function emitAttempt(outcome: TypedAnswerOutcome, answerGiven: string, correct: boolean): void {
  if (!spec.value) {
    return;
  }
  emit('attempt', {
    exerciseId: spec.value.id,
    ...(props.blockId !== undefined ? { blockId: props.blockId } : {}),
    spec: spec.value,
    answerGiven,
    correct,
    outcome,
    attempts: attemptCount.value,
    revealedAnswer: revealedAnswer.value,
  });
}

function applyComposeToInput(event: Event, assign: (value: string) => void): void {
  const target = event.target as HTMLInputElement;
  if (!composeEnabled.value || !hasComposeRules.value) {
    assign(target.value);
    return;
  }
  const cursorUtf16 = target.selectionStart ?? target.value.length;
  const next = applyAt(target.value, cursorUtf16);
  assign(next.text);
  if (next.changed) {
    target.value = next.text;
    if (typeof target.setSelectionRange === 'function') {
      target.setSelectionRange(next.cursor, next.cursor);
    }
  }
}

function handleTypedInput(event: Event): void {
  applyComposeToInput(event, (value) => {
    typedInput.value = value;
  });
}

function handleClozeInput(index: number, event: Event): void {
  applyComposeToInput(event, (value) => {
    const next = [...clozeValues.value];
    next[index] = value;
    clozeValues.value = next;
  });
}

function handleInsertAccent(char: string): void {
  if (!spec.value) {
    return;
  }
  if (spec.value.type === 'typed') {
    const el = typedInputRef.value;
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
    return;
  }
  if (spec.value.type === 'cloze') {
    const idx = clozeActiveIndex.value;
    const el = clozeInputRefs.value[idx];
    const current = clozeValues.value[idx] ?? '';
    if (!el) {
      const next = [...clozeValues.value];
      next[idx] = `${current}${char}`;
      clozeValues.value = next;
      return;
    }
    const start = el.selectionStart ?? current.length;
    const end = el.selectionEnd ?? start;
    const nextInserted = insertAtCaret(current, start, end, char);
    const next = [...clozeValues.value];
    next[idx] = nextInserted.text;
    clozeValues.value = next;
    void nextTick(() => {
      el.focus();
      if (typeof el.setSelectionRange === 'function') {
        el.setSelectionRange(nextInserted.cursor, nextInserted.cursor);
      }
    });
  }
}

function checkExercise(): void {
  if (!spec.value) {
    return;
  }
  attemptCount.value += 1;

  if (spec.value.type === 'multiple_choice') {
    if (selectedOptionIndex.value === null) {
      attemptCount.value -= 1;
      return;
    }
    const chosen = spec.value.options[selectedOptionIndex.value] ?? '';
    const expected = spec.value.options[spec.value.correctIndex] ?? '';
    const correct = selectedOptionIndex.value === spec.value.correctIndex;
    checkedOutcome.value = correct ? 'exact' : 'incorrect';
    checkedUserAnswer.value = chosen;
    checkedExpectedAnswer.value = expected;
    checkedSynonyms.value = [];
    emitAttempt(checkedOutcome.value, chosen, correct);
    return;
  }

  if (spec.value.type === 'word_bank') {
    if (selectedTokenIndices.value.length === 0) {
      attemptCount.value -= 1;
      return;
    }
    const chosen = wordBankSelectedTokens.value.map((item) => item.text).join(' ');
    const expected = spec.value.answer.join(' ');
    const correct = normalizeNfc(chosen).toLowerCase() === normalizeNfc(expected).toLowerCase();
    checkedOutcome.value = correct ? 'exact' : 'incorrect';
    checkedUserAnswer.value = chosen;
    checkedExpectedAnswer.value = expected;
    checkedSynonyms.value = [];
    emitAttempt(checkedOutcome.value, chosen, correct);
    return;
  }

  if (spec.value.type === 'cloze') {
    const blanks = clozeBlanks.value;
    if (blanks.length === 0) {
      return;
    }
    if (blanks.length === 1) {
      const firstBlank = blanks[0];
      const userValue = clozeValues.value[0] ?? '';
      const result = gradeTypedAnswer({
        userAnswer: userValue,
        expectedAnswer: firstBlank?.expected ?? '',
        acceptedAnswers: spec.value.acceptedAnswers,
        accentMode: 'approximate',
      });
      checkedOutcome.value = result.outcome;
      checkedUserAnswer.value = userValue;
      checkedExpectedAnswer.value = result.matchedAnswer;
      checkedSynonyms.value = result.acceptedSynonyms;
      const correct = result.outcome === 'exact' || result.outcome === 'accent_mismatch';
      emitAttempt(result.outcome, userValue, correct);
      return;
    }

    const joinedUser = blanks.map((_, idx) => (clozeValues.value[idx] ?? '').trim()).join(' / ');
    const joinedExpected = blanks.map((blank) => blank.expected).join(' / ');
    const results = blanks.map((blank, idx) =>
      gradeTypedAnswer({
        userAnswer: clozeValues.value[idx] ?? '',
        expectedAnswer: blank.expected,
        accentMode: 'approximate',
      }),
    );
    let worstOutcome: TypedAnswerOutcome = 'exact';
    for (const result of results) {
      if (result.outcome === 'incorrect') {
        worstOutcome = 'incorrect';
        break;
      }
      if (result.outcome === 'close') {
        worstOutcome = 'close';
      } else if (result.outcome === 'accent_mismatch' && worstOutcome === 'exact') {
        worstOutcome = 'accent_mismatch';
      }
    }
    checkedOutcome.value = worstOutcome;
    checkedUserAnswer.value = joinedUser;
    checkedExpectedAnswer.value = joinedExpected;
    checkedSynonyms.value = [];
    emitAttempt(
      worstOutcome,
      joinedUser,
      worstOutcome === 'exact' || worstOutcome === 'accent_mismatch',
    );
    return;
  }

  const result = gradeTypedAnswer({
    userAnswer: typedInput.value,
    expectedAnswer: spec.value.expectedAnswer,
    acceptedAnswers: spec.value.acceptedAnswers,
    accentMode: spec.value.accentMode,
  });
  checkedOutcome.value = result.outcome;
  checkedUserAnswer.value = typedInput.value;
  checkedExpectedAnswer.value = result.matchedAnswer;
  checkedSynonyms.value = result.acceptedSynonyms;
  emitAttempt(
    result.outcome,
    typedInput.value,
    result.outcome === 'exact' || result.outcome === 'accent_mismatch',
  );
}

function revealAnswer(): void {
  if (!spec.value) {
    return;
  }
  revealedAnswer.value = true;
  checkedExpectedAnswer.value = expectedAnswerText.value;
  emitAttempt(checkedOutcome.value ?? 'incorrect', checkedUserAnswer.value, false);
}

function retryAttempt(): void {
  checkedOutcome.value = null;
  if (spec.value?.type === 'typed') {
    void nextTick(() => typedInputRef.value?.focus());
  } else if (spec.value?.type === 'cloze') {
    void nextTick(() => clozeInputRefs.value[clozeActiveIndex.value]?.focus());
  }
}

function addWordBankToken(tokenIdx: number): void {
  if (selectedTokenIndices.value.includes(tokenIdx) || isPassed.value) {
    return;
  }
  selectedTokenIndices.value = [...selectedTokenIndices.value, tokenIdx];
}

function removeWordBankToken(tokenIdx: number): void {
  if (isPassed.value) {
    return;
  }
  selectedTokenIndices.value = selectedTokenIndices.value.filter((idx) => idx !== tokenIdx);
}
</script>

<template>
  <section
    v-if="spec"
    data-qrim-exercise-block
    :data-exercise-id="spec.id"
    :data-exercise-type="spec.type"
    class="space-y-4 rounded-2xl border border-zinc-200/90 bg-surface-card p-4 shadow-2xs sm:p-5 dark:border-zinc-800/90"
  >
    <header class="flex flex-wrap items-center justify-between gap-2">
      <span
        class="inline-flex items-center rounded-full bg-surface-subtle px-2.5 py-1 text-xs font-medium text-zinc-600 dark:text-zinc-300"
      >
        {{ typeBadgeLabel }}
      </span>

      <button
        v-if="spec.theoryRef"
        type="button"
        data-exercise-why-button
        aria-label="Open grammar explanation"
        class="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-teal-700/25 bg-teal-50/70 px-3 text-xs font-semibold text-teal-800 transition-colors hover:bg-teal-100/80 focus-visible:outline-2 focus-visible:outline-accent-primary dark:border-teal-400/30 dark:bg-teal-950/40 dark:text-teal-200"
        @click="handleOpenTheory"
      >
        Why?
      </button>
    </header>

    <p class="font-reading text-base font-medium leading-relaxed text-zinc-900 dark:text-zinc-100">
      <template v-for="(seg, idx) in promptSegments" :key="`${seg.kind}-${idx}`">
        <strong v-if="seg.kind === 'bold'" class="font-semibold">{{ seg.text }}</strong>
        <em v-else-if="seg.kind === 'italic'" class="italic">{{ seg.text }}</em>
        <code
          v-else-if="seg.kind === 'code'"
          class="rounded bg-zinc-100 px-1.5 py-0.5 font-mono text-[0.875em] dark:bg-zinc-800"
          >{{ seg.text }}</code
        >
        <template v-else>{{ seg.text }}</template>
      </template>
    </p>

    <!-- Multiple Choice -->
    <div v-if="spec.type === 'multiple_choice'" class="grid gap-2">
      <button
        v-for="(option, optIdx) in spec.options"
        :key="`${spec.id}-opt-${optIdx}`"
        type="button"
        :aria-pressed="selectedOptionIndex === optIdx"
        class="flex min-h-11 w-full items-center justify-between rounded-xl border px-4 py-2.5 text-left text-base font-reading transition-colors focus-visible:outline-2 focus-visible:outline-accent-primary"
        :class="
          checkedOutcome !== null && optIdx === selectedOptionIndex
            ? isPassed
              ? 'border-emerald-500 bg-emerald-50/70 text-emerald-950 dark:bg-emerald-950/40 dark:text-emerald-100'
              : 'border-rose-400 bg-rose-50/70 text-rose-950 dark:bg-rose-950/40 dark:text-rose-100'
            : selectedOptionIndex === optIdx
              ? 'border-accent-primary bg-teal-50/60 text-zinc-900 dark:bg-teal-950/35 dark:text-zinc-100'
              : 'border-zinc-200/90 bg-surface-canvas text-zinc-800 hover:bg-zinc-100 dark:border-zinc-700/80 dark:text-zinc-200 dark:hover:bg-zinc-800/70'
        "
        @click="selectedOptionIndex = optIdx; checkedOutcome = null"
      >
        <span>{{ option }}</span>
      </button>
    </div>

    <!-- Word Bank -->
    <div v-else-if="spec.type === 'word_bank'" class="space-y-3">
      <div
        aria-label="Selected phrase"
        class="flex min-h-14 flex-wrap items-center gap-2 rounded-xl border border-dashed border-zinc-300 bg-surface-canvas p-2.5 dark:border-zinc-700"
      >
        <span
          v-if="wordBankSelectedTokens.length === 0"
          class="px-1.5 text-sm text-zinc-400 dark:text-zinc-500"
        >
          Tap words below to build your answer
        </span>
        <button
          v-for="item in wordBankSelectedTokens"
          :key="`selected-${item.tokenIdx}`"
          type="button"
          class="inline-flex min-h-11 items-center rounded-lg border border-accent-primary/40 bg-teal-50 px-3 text-base font-medium text-teal-900 transition-colors hover:bg-teal-100 dark:bg-teal-950/50 dark:text-teal-100"
          @click="removeWordBankToken(item.tokenIdx)"
        >
          {{ item.text }}
        </button>
      </div>

      <div class="flex flex-wrap gap-2" aria-label="Word choices">
        <button
          v-for="(token, tokenIdx) in spec.tokens"
          :key="`pool-${tokenIdx}`"
          type="button"
          :disabled="selectedTokenIndices.includes(tokenIdx) || isPassed"
          class="inline-flex min-h-11 items-center rounded-lg border border-zinc-200/90 bg-surface-subtle px-3 text-base font-medium text-zinc-800 transition-colors hover:bg-zinc-200/70 disabled:opacity-35 dark:border-zinc-700 dark:text-zinc-100 dark:hover:bg-zinc-800"
          @click="addWordBankToken(tokenIdx)"
        >
          {{ token }}
        </button>
      </div>
    </div>

    <!-- Cloze -->
    <form v-else-if="spec.type === 'cloze'" class="space-y-3" @submit.prevent="checkExercise">
      <ComposeLegend
        v-if="hasComposeRules && inputFocused"
        :enabled="composeEnabled"
        :pairs="legendPairs"
        @toggle="composeEnabled = !composeEnabled"
      />

      <p class="flex flex-wrap items-center gap-x-1.5 gap-y-2 font-reading text-lg leading-relaxed text-zinc-900 dark:text-zinc-100">
        <template v-for="(part, idx) in clozeParts" :key="`cloze-${idx}`">
          <span v-if="part.kind === 'text'">{{ part.text }}</span>
          <input
            v-else
            :ref="(el) => setClozeRef(el, part.index)"
            :value="clozeValues[part.index] ?? ''"
            type="text"
            autocomplete="off"
            autocapitalize="off"
            autocorrect="off"
            spellcheck="false"
            :aria-label="`Blank ${part.index + 1}`"
            class="min-h-11 w-36 rounded-lg border border-zinc-300 bg-surface-canvas px-3 text-base font-medium text-zinc-900 focus:border-accent-primary focus:outline-none dark:border-zinc-700 dark:text-zinc-100"
            @focus="inputFocused = true; clozeActiveIndex = part.index"
            @input="handleClozeInput(part.index, $event)"
          />
        </template>
      </p>

      <AccentScriptBar
        v-if="inputFocused && accentCharacters.length > 0 && !isPassed"
        :characters="accentCharacters"
        @insert="handleInsertAccent"
      />
    </form>

    <!-- Typed -->
    <form v-else-if="spec.type === 'typed'" class="space-y-3" @submit.prevent="checkExercise">
      <ComposeLegend
        v-if="hasComposeRules && inputFocused"
        :enabled="composeEnabled"
        :pairs="legendPairs"
        @toggle="composeEnabled = !composeEnabled"
      />

      <input
        ref="typedInputRef"
        :value="typedInput"
        type="text"
        autocomplete="off"
        autocapitalize="off"
        autocorrect="off"
        spellcheck="false"
        enterkeyhint="done"
        aria-label="Your typed answer"
        placeholder="Type your answer..."
        class="min-h-12 w-full rounded-xl border border-zinc-300 bg-surface-canvas px-4 py-2.5 text-base font-medium text-zinc-900 focus:border-accent-primary focus:outline-none dark:border-zinc-700 dark:text-zinc-100"
        @focus="inputFocused = true"
        @input="handleTypedInput"
      />

      <AccentScriptBar
        v-if="inputFocused && accentCharacters.length > 0 && !isPassed"
        :characters="accentCharacters"
        @insert="handleInsertAccent"
      />
    </form>

    <!-- Prompt-first hint callouts (before revealing the answer) -->
    <div
      v-if="revealedHints.length > 0 && !isPassed"
      role="status"
      data-exercise-hints
      class="space-y-1.5 rounded-xl border border-amber-300/80 bg-amber-50/70 p-3 text-sm text-amber-950 dark:border-amber-800/70 dark:bg-amber-950/35 dark:text-amber-100"
    >
      <p class="text-xs font-semibold uppercase tracking-wide text-amber-800 dark:text-amber-300">
        Hint
      </p>
      <p v-for="(hint, idx) in revealedHints" :key="`hint-${idx}`" class="leading-relaxed">
        {{ hint }}
      </p>
    </div>

    <!-- Exact/accent match confirmation or post-reveal diff feedback (never auto-advances) -->
    <DiffFeedback
      v-if="checkedOutcome !== null && (isPassed || revealedAnswer)"
      :outcome="checkedOutcome"
      :user-answer="checkedUserAnswer"
      :expected-answer="checkedExpectedAnswer"
      :accepted-synonyms="checkedSynonyms"
      :note-hint="
        spec.type === 'multiple_choice' && spec.explanation ? spec.explanation : undefined
      "
      @continue="retryAttempt"
    />

    <!-- Explicit revealed answer banner if learner revealed without submitting -->
    <div
      v-else-if="revealedAnswer"
      role="status"
      data-exercise-revealed-answer
      class="rounded-xl border border-zinc-200 bg-surface-subtle p-3 text-sm text-zinc-800 dark:border-zinc-700 dark:text-zinc-200"
    >
      <span class="font-medium text-zinc-600 dark:text-zinc-400">Answer:</span>
      <span class="ml-1.5 font-semibold">{{ expectedAnswerText }}</span>
      <p
        v-if="spec.type === 'multiple_choice' && spec.explanation"
        class="mt-1.5 text-xs text-zinc-600 dark:text-zinc-400"
      >
        {{ spec.explanation }}
      </p>
    </div>

    <!-- Calm non-revealing first-wrong feedback -->
    <div
      v-else-if="checkedOutcome !== null && !isPassed"
      role="status"
      class="rounded-xl border border-rose-200/80 bg-rose-50/55 px-3.5 py-2.5 text-sm font-medium text-rose-900 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-100"
    >
      {{
        checkedOutcome === 'close'
          ? 'Almost — check your spelling and try again.'
          : 'Not quite — try again.'
      }}
    </div>

    <footer class="flex flex-wrap items-center justify-between gap-2 pt-1">
      <div class="flex flex-wrap items-center gap-2">
        <button
          v-if="canRevealAnswer"
          type="button"
          data-exercise-reveal-button
          class="inline-flex min-h-11 items-center rounded-lg border border-zinc-300 bg-surface-card px-3.5 text-xs font-semibold text-zinc-700 transition-colors hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-accent-primary dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
          @click="revealAnswer"
        >
          Reveal Answer
        </button>

        <button
          v-if="spec.type === 'word_bank' && selectedTokenIndices.length > 0 && !isPassed"
          type="button"
          class="inline-flex min-h-11 items-center rounded-lg px-3 text-xs font-medium text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
          @click="selectedTokenIndices = []; checkedOutcome = null"
        >
          Clear
        </button>
      </div>

      <button
        v-if="!isPassed"
        type="button"
        data-exercise-check-button
        class="inline-flex min-h-11 items-center rounded-xl bg-accent-primary px-4 text-sm font-semibold text-white transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-primary dark:text-zinc-950"
        @click="checkExercise"
      >
        Check Answer
      </button>
    </footer>
  </section>

  <!-- Calm fallback hiding raw YAML/directives when an exercise payload is invalid -->
  <section
    v-else
    data-qrim-exercise-invalid
    class="rounded-2xl border border-zinc-200/80 bg-surface-subtle p-4 text-sm text-zinc-600 dark:border-zinc-800 dark:text-zinc-400"
  >
    This exercise could not be loaded right now.
  </section>
</template>
