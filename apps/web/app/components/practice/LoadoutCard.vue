<script setup lang="ts">
import { computed } from 'vue';
import ShortcutKbd from '../ui/ShortcutKbd.vue';

const props = defineProps<{
  id: string;
  title: string;
  languageCode: string;
  modes: ReadonlyArray<string>;
  dueReviewCount: number;
  dueNewCount: number;
  shortcutNumber?: number;
  disabled?: boolean;
}>();

const emit = defineEmits<{
  study: [id: string];
}>();

const totalDue = computed(() => props.dueReviewCount + props.dueNewCount);
</script>

<template>
  <article
    class="flex flex-col justify-between gap-4 rounded-xl border border-zinc-200/80 bg-surface-card p-4 shadow-xs transition-colors dark:border-zinc-800/80"
  >
    <div class="flex flex-col gap-2">
      <div class="flex items-start justify-between gap-2">
        <h3 class="text-base font-semibold leading-snug text-zinc-900 dark:text-zinc-100">
          {{ title }}
        </h3>
        <span
          class="inline-flex shrink-0 items-center rounded-md border border-zinc-200 bg-surface-subtle px-2 py-0.5 font-mono text-xs font-medium uppercase text-zinc-600 dark:border-zinc-700 dark:text-zinc-300"
        >
          {{ languageCode }}
        </span>
      </div>

      <div class="flex flex-wrap items-center gap-1.5">
        <span
          v-for="mode in modes"
          :key="mode"
          class="inline-flex items-center rounded-full bg-zinc-100 px-2.5 py-0.5 text-xs font-medium text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
        >
          {{ mode }}
        </span>
      </div>
    </div>

    <div class="flex items-center justify-between gap-3 border-t border-zinc-100 pt-3 dark:border-zinc-800/70">
      <div class="flex items-center gap-2 text-xs font-medium text-zinc-600 dark:text-zinc-400">
        <span>{{ dueReviewCount }} reviews</span>
        <span aria-hidden="true">·</span>
        <span>{{ dueNewCount }} new</span>
      </div>

      <button
        type="button"
        :disabled="disabled || totalDue === 0"
        class="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-accent-primary px-4 py-2 text-sm font-semibold text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-45 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-primary dark:text-zinc-950"
        @click="emit('study', id)"
      >
        <span>Study</span>
        <ShortcutKbd v-if="shortcutNumber !== undefined" :keys="String(shortcutNumber)" />
      </button>
    </div>
  </article>
</template>
