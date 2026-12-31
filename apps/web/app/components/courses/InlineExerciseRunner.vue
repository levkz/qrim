<script setup lang="ts">
import type { ProseMirrorAttrValue } from '@qrim/markdown';
import type { CourseExerciseSpec } from '@qrim/shared';
import { computed } from 'vue';
import ExerciseBlockSlot from '~/editor/blocks/ExerciseBlockSlot.vue';
import type { ExerciseAttemptPayload, TheoryRefPayload } from '~/editor/types';

const props = withDefaults(
  defineProps<{
    exerciseKey: string;
    spec: CourseExerciseSpec;
    languageCode?: string;
    completed?: boolean;
    lessonTitle?: string;
  }>(),
  {
    languageCode: 'fr',
    completed: false,
  },
);

const emit = defineEmits<{
  openTheory: [payload: TheoryRefPayload];
  attempt: [payload: ExerciseAttemptPayload];
}>();

const slotAttrs = computed<Readonly<Record<string, ProseMirrorAttrValue>>>(() => ({
  spec: props.spec as unknown as ProseMirrorAttrValue,
}));
</script>

<template>
  <div class="space-y-2">
    <div v-if="lessonTitle || completed" class="flex items-center justify-between gap-2 px-1">
      <span v-if="lessonTitle" class="text-xs font-medium text-zinc-500 dark:text-zinc-400">
        From: {{ lessonTitle }}
      </span>
      <span
        v-if="completed"
        class="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-xs font-medium text-emerald-700 dark:text-emerald-300"
      >
        ✓ Tried
      </span>
    </div>

    <ExerciseBlockSlot
      :attrs="slotAttrs"
      :block-id="exerciseKey"
      :language-code="languageCode"
      @open-theory="emit('openTheory', $event)"
      @attempt="emit('attempt', $event)"
    />
  </div>
</template>
