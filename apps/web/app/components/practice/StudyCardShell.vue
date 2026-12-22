<script setup lang="ts">
import { computed } from 'vue';
import ShortcutKbd from '../ui/ShortcutKbd.vue';
import SyncStatusBadge, { type SyncBadgeState } from '../ui/SyncStatusBadge.vue';

const props = defineProps<{
  title: string;
  remainingCount: number;
  completedCount: number;
  hasTheoryOrNotes?: boolean;
  theoryOpen?: boolean;
  syncState: SyncBadgeState;
}>();

const emit = defineEmits<{
  exit: [];
  toggleTheory: [];
  flushSync: [];
}>();

const progressPercent = computed(() => {
  const total = props.remainingCount + props.completedCount;
  if (total <= 0) {
    return 100;
  }
  return Math.round((props.completedCount / total) * 100);
});
</script>

<template>
  <div class="flex min-h-[32rem] flex-col rounded-2xl border border-zinc-200/80 bg-surface-canvas dark:border-zinc-800/80">
    <!-- Minimal Top Session Bar -->
    <header
      class="flex min-h-12 items-center justify-between gap-2 border-b border-zinc-200/80 bg-surface-card/90 px-3 py-1.5 rounded-t-2xl dark:border-zinc-800/80"
    >
      <div class="flex min-w-0 items-center gap-2">
        <button
          type="button"
          aria-label="Exit study session"
          class="inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-lg px-2 text-sm font-medium text-zinc-600 transition-colors hover:bg-zinc-100 hover:text-zinc-900 focus-visible:outline-2 focus-visible:outline-accent-primary dark:text-zinc-300 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
          @click="emit('exit')"
        >
          <span aria-hidden="true" class="text-base leading-none">✕</span>
          <ShortcutKbd keys="Esc" />
        </button>
        <span class="truncate text-sm font-medium text-zinc-800 dark:text-zinc-200">
          {{ title }}
        </span>
      </div>

      <div class="hidden sm:flex flex-1 max-w-xs flex-col items-center gap-1 px-2">
        <div class="h-1.5 w-full overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
          <div
            class="h-full rounded-full bg-accent-primary transition-all duration-200"
            :style="{ width: `${progressPercent}%` }"
          />
        </div>
      </div>

      <div class="flex shrink-0 items-center gap-2">
        <span class="text-xs font-medium text-zinc-500 dark:text-zinc-400">
          {{ remainingCount }} left
        </span>
        <button
          v-if="hasTheoryOrNotes !== false"
          type="button"
          :aria-expanded="theoryOpen"
          class="inline-flex min-h-11 items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-accent-primary"
          :class="
            theoryOpen
              ? 'border-accent-primary bg-teal-50 text-accent-primary dark:bg-teal-950/50'
              : 'border-zinc-200 bg-surface-card text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800'
          "
          @click="emit('toggleTheory')"
        >
          <span>Why?</span>
          <ShortcutKbd :keys="['Ctrl', '/']" />
        </button>
        <SyncStatusBadge :state="syncState" class="hidden sm:inline-flex" @flush="emit('flushSync')" />
      </div>
    </header>

    <!-- Center Prompt Canvas -->
    <div class="flex flex-1 flex-col justify-between gap-6 p-4 sm:p-6">
      <div class="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center">
        <slot />
      </div>

      <!-- Bottom Action Dock -->
      <div v-if="$slots.dock" class="mx-auto w-full max-w-xl pt-2">
        <slot name="dock" />
      </div>
    </div>
  </div>
</template>
