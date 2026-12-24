<script setup lang="ts">
import ShortcutKbd from '../ui/ShortcutKbd.vue';

export type GradeRating = 1 | 2 | 3 | 4;

export type GradePreviewOption = {
  rating: GradeRating;
  label: string;
  intervalLabel: string;
};

defineProps<{
  previews: ReadonlyArray<GradePreviewOption>;
  suggestedRating?: GradeRating | null;
  disabled?: boolean;
}>();

const emit = defineEmits<{
  grade: [rating: GradeRating];
}>();

function buttonClasses(rating: GradeRating, isSuggested: boolean): string {
  const ring = isSuggested
    ? 'ring-2 ring-offset-1 ring-accent-primary dark:ring-offset-zinc-950'
    : '';
  switch (rating) {
    case 1:
      return `border-rose-300/80 bg-rose-50/70 text-grade-again hover:bg-rose-100/80 dark:border-rose-800/60 dark:bg-rose-950/30 dark:hover:bg-rose-950/50 ${ring}`;
    case 2:
      return `border-amber-300/80 bg-amber-50/70 text-grade-hard hover:bg-amber-100/80 dark:border-amber-800/60 dark:bg-amber-950/30 dark:hover:bg-amber-950/50 ${ring}`;
    case 3:
      return `border-emerald-300/80 bg-emerald-50/70 text-grade-good hover:bg-emerald-100/80 dark:border-emerald-800/60 dark:bg-emerald-950/30 dark:hover:bg-emerald-950/50 ${ring}`;
    case 4:
      return `border-sky-300/80 bg-sky-50/70 text-grade-easy hover:bg-sky-100/80 dark:border-sky-800/60 dark:bg-sky-950/30 dark:hover:bg-sky-950/50 ${ring}`;
  }
}
</script>

<template>
  <div class="grid grid-cols-2 gap-2 sm:grid-cols-4" role="group" aria-label="Grade recall">
    <button
      v-for="item in previews"
      :key="item.rating"
      type="button"
      :disabled="disabled"
      :data-suggested="suggestedRating === item.rating ? 'true' : undefined"
      :class="buttonClasses(item.rating, suggestedRating === item.rating)"
      class="flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-xl border px-3 py-2 text-center transition-colors disabled:cursor-not-allowed disabled:opacity-45 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-primary"
      @click="emit('grade', item.rating)"
    >
      <span class="text-[11px] font-medium opacity-80">{{ item.intervalLabel }}</span>
      <span class="inline-flex items-center gap-1.5 text-sm font-semibold">
        <span>{{ item.label }}</span>
        <span v-if="suggestedRating === item.rating" class="sr-only">(suggested)</span>
        <ShortcutKbd :keys="String(item.rating)" />
      </span>
    </button>
  </div>
</template>
