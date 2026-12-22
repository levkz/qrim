<script setup lang="ts">
import { computed } from 'vue';

export type CompetenceLevel = 'not_started' | 'covered' | 'demonstrated';

const props = defineProps<{
  level: CompetenceLevel;
}>();

const badgeConfig = computed(() => {
  switch (props.level) {
    case 'not_started':
      return {
        label: 'Not started',
        classes:
          'border-zinc-200 bg-zinc-100/80 text-zinc-600 dark:border-zinc-700 dark:bg-zinc-800/70 dark:text-zinc-300',
      };
    case 'covered':
      return {
        label: 'Covered',
        classes:
          'border-teal-600/60 bg-transparent text-teal-700 dark:border-teal-400/60 dark:text-teal-300',
      };
    case 'demonstrated':
      return {
        label: 'Demonstrated',
        classes:
          'border-emerald-600 bg-emerald-600 text-white dark:border-emerald-500 dark:bg-emerald-500 dark:text-zinc-950',
      };
  }
});
</script>

<template>
  <span
    :class="badgeConfig.classes"
    class="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap"
  >
    <span
      v-if="level === 'demonstrated'"
      class="size-1.5 rounded-full bg-current"
      aria-hidden="true"
    />
    {{ badgeConfig.label }}
  </span>
</template>
