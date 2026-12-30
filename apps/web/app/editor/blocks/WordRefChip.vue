<script setup lang="ts">
import type { WordRefPayload } from '../types';

const props = defineProps<{
  payload: WordRefPayload;
}>();

const emit = defineEmits<{
  selectWord: [payload: WordRefPayload];
}>();

function handleClick(): void {
  emit('selectWord', props.payload);
}
</script>

<template>
  <button
    type="button"
    data-qrim-word-ref
    :data-word-sense="payload.sense ?? undefined"
    :aria-label="`Look up ${payload.label}`"
    class="relative inline-flex items-baseline rounded-md bg-teal-50/75 px-1.5 py-0.5 font-medium text-teal-900 underline decoration-dotted decoration-accent-primary/70 underline-offset-4 transition-colors before:absolute before:-inset-x-1 before:-inset-y-2.5 before:content-[''] hover:bg-teal-100/80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-primary dark:bg-teal-950/45 dark:text-teal-200 dark:hover:bg-teal-900/55"
    @click="handleClick"
  >
    {{ payload.label }}
  </button>
</template>
