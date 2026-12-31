<script setup lang="ts">
import { useCourses } from '~/composables/use-courses';

definePageMeta({
  layout: 'app',
});

const { courses, isLoading, error, refresh } = useCourses();
</script>

<template>
  <div class="mx-auto max-w-4xl space-y-6">
    <header class="space-y-1">
      <h1 class="text-2xl font-semibold tracking-tight text-zinc-950 dark:text-zinc-50">
        Courses
      </h1>
      <p class="text-sm text-zinc-600 dark:text-zinc-400">
        Structured CEFR-aligned lessons, grammar reference, and side-by-side personal notes.
      </p>
    </header>

    <div v-if="isLoading" class="grid gap-4 sm:grid-cols-2" aria-busy="true">
      <div
        v-for="idx in 2"
        :key="idx"
        class="h-40 animate-pulse rounded-2xl border border-zinc-200/80 bg-surface-card p-5 dark:border-zinc-800/80"
      />
    </div>

    <div
      v-else-if="error"
      class="rounded-2xl border border-zinc-200/80 bg-surface-card p-6 text-center space-y-3 dark:border-zinc-800/80"
    >
      <p class="text-sm text-zinc-700 dark:text-zinc-300">
        Could not load courses: {{ error.message }}
      </p>
      <UButton type="button" variant="outline" color="neutral" class="min-h-11" @click="refresh">
        Retry
      </UButton>
    </div>

    <div
      v-else-if="courses.length === 0"
      class="rounded-2xl border border-zinc-200/80 bg-surface-card p-8 text-center space-y-3 dark:border-zinc-800/80"
    >
      <h2 class="text-base font-semibold text-zinc-900 dark:text-zinc-100">
        No published courses yet
      </h2>
      <p class="text-sm text-zinc-600 dark:text-zinc-400">
        You can continue studying your personal flashcard decks in Today's Session.
      </p>
      <NuxtLink
        to="/app"
        class="inline-flex min-h-11 items-center justify-center rounded-xl bg-accent-primary px-4 text-sm font-semibold text-white dark:text-zinc-950"
      >
        Back to Today
      </NuxtLink>
    </div>

    <div v-else class="grid gap-4 sm:grid-cols-2">
      <NuxtLink
        v-for="course in courses"
        :key="course.id"
        :to="`/app/courses/${course.slug}`"
        class="flex flex-col justify-between rounded-2xl border border-zinc-200/80 bg-surface-card p-5 transition-colors hover:border-accent-primary/60 dark:border-zinc-800/80"
      >
        <div class="space-y-2">
          <div class="flex flex-wrap items-center gap-2">
            <span class="rounded-full bg-surface-subtle px-2.5 py-0.5 font-mono text-xs font-medium text-zinc-700 dark:text-zinc-300">
              {{ course.targetLanguage }}
            </span>
            <span
              v-for="level in course.cefrLevels"
              :key="level"
              class="rounded-full border border-zinc-200 px-2 py-0.5 text-xs font-medium text-zinc-600 dark:border-zinc-700 dark:text-zinc-300"
            >
              {{ level }}
            </span>
          </div>
          <h2 class="text-lg font-semibold text-zinc-950 dark:text-zinc-50">
            {{ course.title }}
          </h2>
          <p v-if="course.description" class="line-clamp-2 text-sm text-zinc-600 dark:text-zinc-400">
            {{ course.description }}
          </p>
        </div>

        <div class="mt-4 flex items-center justify-between pt-2 text-xs font-medium text-accent-primary">
          <span>Open Course Tree →</span>
        </div>
      </NuxtLink>
    </div>
  </div>
</template>
