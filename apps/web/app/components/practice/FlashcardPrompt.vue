<script setup lang="ts">
import type { LoadoutDueCard } from '@qrim/shared';
import { computed } from 'vue';

const props = defineProps<{
  card: LoadoutDueCard;
  revealed: boolean;
  isRequeued?: boolean;
}>();

const isL2ToL1 = computed(() => props.card.direction === 'l2_to_l1');

const promptText = computed(() =>
  isL2ToL1.value ? props.card.content.front : props.card.content.back,
);

const answerText = computed(() =>
  isL2ToL1.value ? props.card.content.back : props.card.content.front,
);

const otherAcceptedAnswers = computed(() =>
  props.card.content.acceptedAnswers.filter(
    (ans) => ans.trim().toLowerCase() !== answerText.value.trim().toLowerCase(),
  ),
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
</script>

<template>
  <article
    class="flex flex-col gap-5 rounded-2xl border border-zinc-200/80 bg-surface-card p-6 shadow-xs dark:border-zinc-800/80"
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
    <div class="py-4 text-center">
      <p class="mb-2 text-xs font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
        {{ isL2ToL1 ? 'Recall meaning' : 'Recall target' }}
      </p>
      <p class="text-2xl font-medium leading-relaxed text-zinc-900 sm:text-3xl dark:text-zinc-50">
        {{ promptText }}
      </p>
    </div>

    <!-- Revealed Answer -->
    <div
      v-if="revealed"
      class="space-y-3 border-t border-zinc-200/70 pt-5 text-center dark:border-zinc-800/70"
    >
      <p class="text-xl font-semibold leading-relaxed text-accent-primary sm:text-2xl">
        {{ answerText }}
      </p>

      <div
        v-if="otherAcceptedAnswers.length > 0"
        class="flex flex-wrap items-center justify-center gap-1.5 text-xs text-zinc-600 dark:text-zinc-400"
      >
        <span class="font-medium">Also accepted:</span>
        <span
          v-for="alt in otherAcceptedAnswers"
          :key="alt"
          class="rounded-md bg-surface-subtle px-2 py-0.5 font-medium text-zinc-700 dark:text-zinc-200"
        >
          {{ alt }}
        </span>
      </div>
    </div>
  </article>
</template>
