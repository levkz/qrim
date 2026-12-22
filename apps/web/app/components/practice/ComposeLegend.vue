<script setup lang="ts">
import { ref } from 'vue';
import ShortcutKbd from '../ui/ShortcutKbd.vue';

defineProps<{
  enabled: boolean;
  pairs: ReadonlyArray<readonly [string, string]>;
}>();

const emit = defineEmits<{
  toggle: [];
}>();

const legendExpanded = ref(false);
</script>

<template>
  <div class="flex flex-col gap-2">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <button
        type="button"
        :aria-pressed="enabled"
        class="inline-flex min-h-11 items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-accent-primary"
        :class="
          enabled
            ? 'border-teal-600/40 bg-teal-50/70 text-accent-primary dark:border-teal-400/40 dark:bg-teal-950/40'
            : 'border-zinc-200 bg-surface-card text-zinc-600 dark:border-zinc-700 dark:text-zinc-400'
        "
        @click="emit('toggle')"
      >
        <span
          class="size-2 rounded-full"
          :class="enabled ? 'bg-accent-primary' : 'bg-zinc-400'"
          aria-hidden="true"
        />
        <span>Compose: {{ enabled ? 'ON' : 'OFF' }}</span>
        <ShortcutKbd :keys="['Ctrl', 'P']" />
      </button>

      <button
        type="button"
        :aria-expanded="legendExpanded"
        class="inline-flex min-h-11 items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 focus-visible:outline-2 focus-visible:outline-accent-primary dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
        @click="legendExpanded = !legendExpanded"
      >
        <span>{{ legendExpanded ? 'Hide triggers' : 'Compose triggers' }}</span>
        <span aria-hidden="true">{{ legendExpanded ? '▴' : '▾' }}</span>
      </button>
    </div>

    <div
      v-if="legendExpanded"
      class="flex flex-wrap gap-2 rounded-xl border border-zinc-200/80 bg-surface-subtle p-2.5 font-mono text-xs text-zinc-700 dark:border-zinc-800 dark:text-zinc-300"
    >
      <span
        v-for="[trigger, replacement] in pairs"
        :key="trigger"
        class="inline-flex items-center gap-1 rounded bg-surface-card px-2 py-0.5 shadow-2xs"
      >
        <span class="text-zinc-500">{{ trigger }}</span>
        <span aria-hidden="true">→</span>
        <span class="font-semibold text-zinc-900 dark:text-zinc-100">{{ replacement }}</span>
      </span>
    </div>
  </div>
</template>
