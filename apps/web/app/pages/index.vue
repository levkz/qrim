<script setup lang="ts">
import { computed } from 'vue';
import { useSession } from '~/composables/use-session';

const { isAuthenticated } = useSession();

const primaryCtaTarget = computed(() => (isAuthenticated.value ? '/app' : '/login'));
const primaryCtaLabel = computed(() =>
  isAuthenticated.value ? 'Open Study Workspace' : 'Start Studying',
);

const pillars = [
  {
    eyebrow: '01 · Structured Courses',
    title: 'Theory & Practice Linked Both Ways',
    description:
      'Follow CEFR-aligned lessons with inline exercises. Jump from any missed prompt straight to the explaining grammar rule, or launch targeted drills from any chapter.',
  },
  {
    eyebrow: '02 · FSRS-6 & Typing Recall',
    title: 'Evidence-Based Spaced Repetition',
    description:
      'Practice with 4-grade FSRS-6 scheduling, synonym- and typo-aware typed recall, and built-in accent compose triggers—calm, fast, and offline-ready.',
  },
  {
    eyebrow: '03 · Personal Ownership',
    title: 'Side-by-Side Notes & Open Export',
    description:
      'Keep bookmarks and personal notes beside canonical course prose without losing updates. Export your decks, notes, and review logs in open formats anytime.',
  },
] as const;
</script>

<template>
  <div class="space-y-12 py-4 sm:py-8">
    <section
      aria-labelledby="hero-heading"
      class="mx-auto max-w-3xl space-y-6 rounded-2xl border border-zinc-200/80 bg-surface-card p-6 sm:p-10 dark:border-zinc-800/80"
    >
      <p class="text-xs font-semibold uppercase tracking-wider text-accent-primary">
        Open-Source Language Study Studio
      </p>

      <h1
        id="hero-heading"
        class="font-reading text-3xl font-semibold tracking-tight text-zinc-950 sm:text-4xl dark:text-zinc-50"
      >
        Structured courses, spaced repetition, and personal notes in one calm workspace.
      </h1>

      <p class="max-w-2xl text-base leading-relaxed text-zinc-600 sm:text-lg dark:text-zinc-300">
        Qrim pairs explicit grammar handbooks with precision FSRS-6 flashcards and side-by-side
        notebooks—built for serious self-studiers and less-taught languages, with zero streaks or
        gamification noise.
      </p>

      <div class="flex flex-col gap-3 pt-2 sm:flex-row sm:flex-wrap sm:items-center">
        <UButton
          :to="primaryCtaTarget"
          color="primary"
          size="lg"
          class="min-h-11 justify-center px-5"
        >
          {{ primaryCtaLabel }}
        </UButton>
        <UButton
          to="/courses"
          variant="outline"
          color="neutral"
          size="lg"
          class="min-h-11 justify-center px-5"
        >
          Browse Courses
        </UButton>
        <UButton
          v-if="!isAuthenticated"
          to="/app"
          variant="ghost"
          color="neutral"
          size="lg"
          class="min-h-11 justify-center px-4"
        >
          Open Workspace
        </UButton>
      </div>
    </section>

    <section aria-labelledby="pillars-heading" class="space-y-4">
      <h2 id="pillars-heading" class="sr-only">Core Study Principles</h2>
      <div class="grid gap-4 md:grid-cols-3">
        <UCard
          v-for="pillar in pillars"
          :key="pillar.title"
          class="border border-zinc-200/80 bg-surface-card dark:border-zinc-800/80"
        >
          <div class="space-y-2">
            <p class="font-mono text-xs font-medium text-accent-primary">
              {{ pillar.eyebrow }}
            </p>
            <h3 class="text-base font-semibold text-zinc-950 dark:text-zinc-50">
              {{ pillar.title }}
            </h3>
            <p class="text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
              {{ pillar.description }}
            </p>
          </div>
        </UCard>
      </div>
    </section>
  </div>
</template>
