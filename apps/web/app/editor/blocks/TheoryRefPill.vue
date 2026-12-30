<script setup lang="ts">
import type { TheoryRefPayload } from '../types';

const props = defineProps<{
  payload: TheoryRefPayload;
}>();

const emit = defineEmits<{
  openTheory: [payload: TheoryRefPayload];
}>();

function handleClick(): void {
  emit('openTheory', props.payload);
}
</script>

<template>
  <button
    type="button"
    data-qrim-theory-ref
    :data-theory-ref="payload.ref ?? undefined"
    :aria-label="`Open explanation for ${payload.label}`"
    class="relative inline-flex items-center gap-1 rounded-full border border-teal-700/30 bg-teal-50 px-2.5 py-0.5 text-sm font-medium text-teal-800 transition-colors before:absolute before:-inset-x-1 before:-inset-y-2.5 before:content-[''] hover:border-teal-700/55 hover:bg-teal-100/80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-primary dark:border-teal-400/30 dark:bg-teal-950/40 dark:text-teal-200 dark:hover:bg-teal-900/55"
    @click="handleClick"
  >
    <svg
      aria-hidden="true"
      class="size-3.5 shrink-0 opacity-80"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
    >
      <path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20" />
    </svg>
    <span>{{ payload.label }}</span>
  </button>
</template>
