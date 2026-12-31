<script setup lang="ts">
import { computed } from 'vue';
import CourseTree from '~/components/courses/CourseTree.vue';
import { useCourseTree } from '~/composables/use-courses';
import { useSession } from '~/composables/use-session';

const route = useRoute();
const slug = computed(() => {
  const param = route.params.slug;
  return Array.isArray(param) ? (param[0] ?? '') : (param ?? '');
});

const { isAuthenticated } = useSession();
const { tree, isLoading, error, refresh } = useCourseTree(slug, {
  includeCompetence: false,
});
</script>

<template>
  <div class="mx-auto max-w-3xl px-4 py-8 sm:px-6 space-y-6">
    <NuxtLink
      to="/courses"
      class="inline-flex min-h-11 items-center text-sm font-medium text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
    >
      ← All Courses
    </NuxtLink>

    <div v-if="isLoading" class="space-y-4" aria-busy="true">
      <div class="h-8 w-2/3 animate-pulse rounded bg-zinc-200 dark:bg-zinc-800" />
      <div class="h-4 w-full animate-pulse rounded bg-zinc-200 dark:bg-zinc-800" />
      <div class="h-48 animate-pulse rounded-2xl bg-zinc-200 dark:bg-zinc-800" />
    </div>

    <div
      v-else-if="error || !tree"
      class="rounded-2xl border border-zinc-200/80 bg-surface-card p-6 text-center space-y-3 dark:border-zinc-800/80"
    >
      <p class="text-sm text-zinc-700 dark:text-zinc-300">
        {{ error ? error.message : 'Course not found.' }}
      </p>
      <UButton type="button" variant="outline" color="neutral" class="min-h-11" @click="refresh">
        Retry
      </UButton>
    </div>

    <template v-else>
      <header class="rounded-2xl border border-zinc-200/80 bg-surface-card p-6 space-y-4 dark:border-zinc-800/80">
        <div class="flex flex-wrap items-center gap-2">
          <span class="rounded-full bg-surface-subtle px-2.5 py-0.5 font-mono text-xs font-medium text-zinc-700 dark:text-zinc-300">
            {{ tree.course.sourceLanguage }} → {{ tree.course.targetLanguage }}
          </span>
          <span
            v-for="level in tree.course.cefrLevels"
            :key="level"
            class="rounded-full border border-zinc-200 px-2 py-0.5 text-xs font-medium text-zinc-600 dark:border-zinc-700 dark:text-zinc-300"
          >
            {{ level }}
          </span>
          <span class="text-xs text-zinc-500 dark:text-zinc-400">
            v{{ tree.revision.version }} · {{ tree.course.license }}
          </span>
        </div>

        <div class="space-y-1.5">
          <h1 class="text-2xl font-semibold tracking-tight text-zinc-950 sm:text-3xl dark:text-zinc-50">
            {{ tree.course.title }}
          </h1>
          <p v-if="tree.course.description" class="text-base leading-relaxed text-zinc-600 dark:text-zinc-400">
            {{ tree.course.description }}
          </p>
        </div>

        <div class="flex flex-wrap items-center gap-3 pt-1">
          <NuxtLink
            v-if="isAuthenticated"
            :to="`/app/courses/${tree.course.slug}`"
            class="inline-flex min-h-11 items-center justify-center rounded-xl bg-accent-primary px-5 text-sm font-semibold text-white hover:opacity-90 dark:text-zinc-950"
          >
            Open in Workspace →
          </NuxtLink>
          <NuxtLink
            v-else
            :to="`/login?redirect=/app/courses/${tree.course.slug}`"
            class="inline-flex min-h-11 items-center justify-center rounded-xl bg-accent-primary px-5 text-sm font-semibold text-white hover:opacity-90 dark:text-zinc-950"
          >
            Sign in to save progress &amp; notes
          </NuxtLink>
        </div>
      </header>

      <CourseTree :tree="tree" :readonly="true" />
    </template>
  </div>
</template>
