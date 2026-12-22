<script setup lang="ts">
import { computed } from 'vue';
import ShortcutKbd from './ShortcutKbd.vue';

export type SyncBadgeState =
  | { status: 'synced' }
  | { status: 'syncing'; pendingCount: number }
  | { status: 'pending'; pendingCount: number }
  | { status: 'offline'; pendingCount: number }
  | { status: 'error'; pendingCount: number; message?: string };

const props = defineProps<{
  state: SyncBadgeState;
}>();

const emit = defineEmits<{
  flush: [];
}>();

const isInteractive = computed(
  () =>
    props.state.status === 'error' ||
    (props.state.status === 'pending' && props.state.pendingCount > 0),
);

const label = computed(() => {
  switch (props.state.status) {
    case 'synced':
      return 'Synced';
    case 'syncing':
      return `Syncing (${props.state.pendingCount})`;
    case 'pending':
      return `${props.state.pendingCount} pending`;
    case 'offline':
      return props.state.pendingCount > 0
        ? `Offline · Ready (${props.state.pendingCount} pending)`
        : 'Offline · Ready';
    case 'error':
      return `${props.state.pendingCount} unsynced · Tap to retry`;
  }
});

const dotClass = computed(() => {
  switch (props.state.status) {
    case 'synced':
      return 'bg-emerald-500';
    case 'syncing':
      return 'bg-teal-500 animate-pulse';
    case 'pending':
      return 'bg-amber-500';
    case 'offline':
      return 'bg-zinc-400';
    case 'error':
      return 'bg-amber-500';
  }
});

const pillClass = computed(() => {
  if (props.state.status === 'error') {
    return 'border-amber-500/40 bg-amber-50/80 text-amber-800 hover:bg-amber-100/80 dark:border-amber-500/30 dark:bg-amber-950/40 dark:text-amber-200 dark:hover:bg-amber-950/60';
  }
  return 'border-zinc-200/80 bg-surface-card text-zinc-600 dark:border-zinc-800 dark:text-zinc-300';
});

function handleClick(): void {
  if (isInteractive.value) {
    emit('flush');
  }
}
</script>

<template>
  <button
    v-if="isInteractive"
    type="button"
    :class="pillClass"
    class="inline-flex min-h-11 items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-primary"
    :aria-label="label"
    @click="handleClick"
  >
    <span :class="dotClass" class="size-2 shrink-0 rounded-full" aria-hidden="true" />
    <span>{{ label }}</span>
    <ShortcutKbd keys="s" />
  </button>
  <span
    v-else
    :class="pillClass"
    class="inline-flex min-h-8 items-center gap-2 rounded-full border px-2.5 py-1 text-xs font-medium"
    role="status"
  >
    <span :class="dotClass" class="size-2 shrink-0 rounded-full" aria-hidden="true" />
    <span>{{ label }}</span>
  </span>
</template>
