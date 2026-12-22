<script setup lang="ts">
/**
 * Keyboard shortcut hint badge rendered strictly on `md:`+ pointer-capable viewports.
 * Hidden on mobile (`< 768px`) per ADR-0013 so touch UIs stay uncluttered.
 */
defineProps<{
  keys: string | ReadonlyArray<string>;
}>();
</script>

<template>
  <kbd
    class="hidden md:inline-flex items-center gap-0.5 rounded border border-zinc-300/80 bg-zinc-100/90 px-1.5 py-0.5 font-mono text-[11px] font-medium leading-none text-zinc-600 dark:border-zinc-700/80 dark:bg-zinc-800/90 dark:text-zinc-300"
  >
    <template v-if="typeof keys === 'string'">
      {{ keys }}
    </template>
    <template v-else>
      <span v-for="(key, index) in keys" :key="`${key}-${index}`">
        <span v-if="index > 0" class="mx-0.5 text-zinc-400">+</span>{{ key }}
      </span>
    </template>
  </kbd>
</template>
