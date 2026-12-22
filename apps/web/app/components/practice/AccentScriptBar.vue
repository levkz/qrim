<script setup lang="ts">
/**
 * Touch-first on-screen accent and script character bar.
 * Uses `@mousedown.prevent` so tapping a character inserts at the caret without stealing focus.
 */
defineProps<{
  characters: ReadonlyArray<string>;
}>();

const emit = defineEmits<{
  insert: [char: string];
}>();
</script>

<template>
  <div
    class="flex flex-wrap items-center gap-1.5"
    role="toolbar"
    aria-label="Special characters"
  >
    <button
      v-for="char in characters"
      :key="char"
      type="button"
      :aria-label="`Insert ${char}`"
      class="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-zinc-200/90 bg-surface-card px-2.5 text-base font-medium text-zinc-800 shadow-2xs transition-colors hover:bg-zinc-100 active:bg-zinc-200 focus-visible:outline-2 focus-visible:outline-accent-primary dark:border-zinc-700 dark:text-zinc-100 dark:hover:bg-zinc-800"
      @mousedown.prevent
      @click="emit('insert', char)"
    >
      {{ char }}
    </button>
  </div>
</template>
