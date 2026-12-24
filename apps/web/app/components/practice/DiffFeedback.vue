<script setup lang="ts">
import type { TypedAnswerOutcome } from '@qrim/shared';
import { computed } from 'vue';
import ShortcutKbd from '../ui/ShortcutKbd.vue';

export type DiffOutcome = TypedAnswerOutcome;

type DiffToken = {
  type: 'equal' | 'add' | 'remove';
  text: string;
};

const props = defineProps<{
  outcome: DiffOutcome;
  userAnswer: string;
  expectedAnswer: string;
  acceptedSynonyms?: ReadonlyArray<string>;
  noteHint?: string;
}>();

const emit = defineEmits<{
  continue: [];
}>();

function computeCodepointDiff(actual: string, expected: string): ReadonlyArray<DiffToken> {
  const a = Array.from(actual);
  const b = Array.from(expected);
  const m = a.length;
  const n = b.length;

  const dp: number[][] = Array.from({ length: m + 1 }, () =>
    Array.from({ length: n + 1 }, () => 0),
  );

  for (let i = m - 1; i >= 0; i--) {
    const row = dp[i];
    const nextRow = dp[i + 1];
    if (!row || !nextRow) continue;
    for (let j = n - 1; j >= 0; j--) {
      if (a[i] === b[j]) {
        row[j] = (nextRow[j + 1] ?? 0) + 1;
      } else {
        row[j] = Math.max(nextRow[j] ?? 0, row[j + 1] ?? 0);
      }
    }
  }

  const tokens: DiffToken[] = [];
  let i = 0;
  let j = 0;
  while (i < m || j < n) {
    if (i < m && j < n && a[i] === b[j]) {
      tokens.push({ type: 'equal', text: a[i] ?? '' });
      i++;
      j++;
    } else if (j < n && (i >= m || (dp[i]?.[j + 1] ?? 0) >= (dp[i + 1]?.[j] ?? 0))) {
      tokens.push({ type: 'add', text: b[j] ?? '' });
      j++;
    } else if (i < m) {
      tokens.push({ type: 'remove', text: a[i] ?? '' });
      i++;
    }
  }
  return tokens;
}

const diffTokens = computed(() =>
  computeCodepointDiff(props.userAnswer.trim(), props.expectedAnswer.trim()),
);

const bannerConfig = computed(() => {
  switch (props.outcome) {
    case 'exact':
      return {
        title: 'Exact match',
        classes:
          'border-emerald-300/80 bg-emerald-50/70 text-emerald-900 dark:border-emerald-800/70 dark:bg-emerald-950/35 dark:text-emerald-100',
      };
    case 'accent_mismatch':
      return {
        title: 'Check diacritics / accents',
        classes:
          'border-amber-300/80 bg-amber-50/70 text-amber-900 dark:border-amber-800/70 dark:bg-amber-950/35 dark:text-amber-100',
      };
    case 'close':
      return {
        title: 'Close — check spelling',
        classes:
          'border-amber-300/80 bg-amber-50/70 text-amber-900 dark:border-amber-800/70 dark:bg-amber-950/35 dark:text-amber-100',
      };
    case 'incorrect':
      return {
        title: 'Not quite — review the difference',
        classes:
          'border-rose-300/80 bg-rose-50/70 text-rose-900 dark:border-rose-800/70 dark:bg-rose-950/35 dark:text-rose-100',
      };
  }
});
</script>

<template>
  <div
    :class="bannerConfig.classes"
    class="flex flex-col gap-3 rounded-xl border p-4"
    role="status"
    aria-live="polite"
  >
    <div class="flex items-center justify-between gap-2">
      <p class="text-sm font-semibold">{{ bannerConfig.title }}</p>
      <button
        type="button"
        class="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-current/25 bg-surface-card/80 px-3 py-1.5 text-xs font-semibold text-zinc-900 transition-colors hover:bg-surface-card focus-visible:outline-2 focus-visible:outline-accent-primary dark:text-zinc-100"
        @click="emit('continue')"
      >
        <span>Continue</span>
        <ShortcutKbd keys="Enter" />
      </button>
    </div>

    <div v-if="outcome !== 'exact'" class="flex flex-col gap-1.5 text-base font-reading">
      <div class="flex flex-wrap items-baseline leading-relaxed" aria-label="Answer diff">
        <span
          v-for="(token, idx) in diffTokens"
          :key="`${idx}-${token.type}`"
          class="whitespace-pre"
          :class="{
            'text-zinc-900 dark:text-zinc-100': token.type === 'equal',
            'rounded bg-emerald-200/80 px-0.5 font-semibold text-emerald-950 dark:bg-emerald-900/70 dark:text-emerald-100':
              token.type === 'add',
            'rounded bg-rose-200/80 px-0.5 line-through text-rose-950 dark:bg-rose-900/70 dark:text-rose-100':
              token.type === 'remove',
          }"
          >{{ token.text }}</span
        >
      </div>
      <p class="text-xs opacity-85">
        Expected: <span class="font-semibold">{{ expectedAnswer }}</span>
      </p>
    </div>

    <p v-if="noteHint" class="text-xs leading-relaxed opacity-90">
      {{ noteHint }}
    </p>

    <div v-if="acceptedSynonyms && acceptedSynonyms.length > 0" class="flex flex-wrap items-center gap-1.5 text-xs">
      <span class="opacity-75">Also accepted:</span>
      <span
        v-for="synonym in acceptedSynonyms"
        :key="synonym"
        class="rounded-md bg-surface-card/70 px-2 py-0.5 font-medium"
      >
        {{ synonym }}
      </span>
    </div>
  </div>
</template>
