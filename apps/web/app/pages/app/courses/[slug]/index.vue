<script setup lang="ts">
import { computed, ref } from 'vue';
import CourseTree from '~/components/courses/CourseTree.vue';
import { useCourseChapters } from '~/composables/use-annotations';
import { useCourseTree } from '~/composables/use-courses';

definePageMeta({
  layout: 'app',
});

const route = useRoute();
const router = useRouter();
const slug = computed(() => {
  const param = route.params.slug;
  return Array.isArray(param) ? (param[0] ?? '') : (param ?? '');
});

const { tree, competence, isLoading, error, refresh } = useCourseTree(slug);
const courseId = computed(() => tree.value?.course.id ?? '');
const { chapters, createChapter } = useCourseChapters(courseId, () => courseId.value.length > 0);

const showNewChapterModal = ref(false);
const newChapterAfterUnitId = ref<string | null>(null);
const newChapterTitle = ref('');
const newChapterError = ref<string | null>(null);
const isCreatingChapter = ref(false);

const nextLessonSlug = computed(() => {
  if (!tree.value) {
    return null;
  }
  const compMap = new Map(
    (competence.value?.lessons ?? []).map((item) => [item.lessonSlug, item.status]),
  );
  for (const unit of tree.value.units) {
    for (const lesson of unit.lessons) {
      const status = compMap.get(lesson.slug);
      if (status !== 'covered' && status !== 'demonstrated') {
        return lesson.slug;
      }
    }
  }
  return tree.value.units[0]?.lessons[0]?.slug ?? null;
});

function openAddChapter(afterUnitId: string | null): void {
  newChapterAfterUnitId.value = afterUnitId;
  newChapterTitle.value = '';
  newChapterError.value = null;
  showNewChapterModal.value = true;
}

function slugifyTitle(title: string): string {
  const base = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  const suffix = Date.now().toString(36).slice(-4);
  return base.length >= 2 ? `${base}-${suffix}` : `note-${suffix}`;
}

async function handleCreateChapter(): Promise<void> {
  const title = newChapterTitle.value.trim();
  if (title.length === 0) {
    newChapterError.value = 'Please enter a title for your notebook page.';
    return;
  }
  isCreatingChapter.value = true;
  newChapterError.value = null;
  try {
    const created = await createChapter({
      afterUnitId: newChapterAfterUnitId.value,
      slug: slugifyTitle(title),
      title,
      markdownSource: `# ${title}\n\n`,
      position: chapters.value.length,
    });
    showNewChapterModal.value = false;
    await router.push(`/app/courses/${slug.value}/chapters/${created.id}`);
  } catch (err) {
    newChapterError.value = err instanceof Error ? err.message : 'Failed to create notebook page.';
  } finally {
    isCreatingChapter.value = false;
  }
}
</script>

<template>
  <div class="mx-auto max-w-3xl space-y-6">
    <div class="flex items-center justify-between gap-2">
      <NuxtLink
        to="/app/courses"
        class="inline-flex min-h-11 items-center text-sm font-medium text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
      >
        ← All Courses
      </NuxtLink>
    </div>

    <div v-if="isLoading" class="space-y-4" aria-busy="true">
      <div class="h-36 animate-pulse rounded-2xl border border-zinc-200/80 bg-surface-card p-6 dark:border-zinc-800/80" />
      <div class="h-48 animate-pulse rounded-2xl border border-zinc-200/80 bg-surface-card p-6 dark:border-zinc-800/80" />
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
        <div class="flex flex-wrap items-center justify-between gap-2">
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
          </div>
          <span
            v-if="competence"
            class="text-xs font-medium text-zinc-600 dark:text-zinc-400"
          >
            Can-Dos:
            <strong class="text-teal-700 dark:text-teal-300">{{ competence.summary.canDoCounts.covered }} Covered</strong>
            ·
            <strong class="text-emerald-700 dark:text-emerald-300">{{ competence.summary.canDoCounts.demonstrated }} Demonstrated</strong>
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
            v-if="nextLessonSlug"
            :to="`/app/courses/${tree.course.slug}/lessons/${nextLessonSlug}`"
            class="inline-flex min-h-11 items-center justify-center rounded-xl bg-accent-primary px-5 text-sm font-semibold text-white hover:opacity-90 dark:text-zinc-950"
          >
            Continue Next Lesson →
          </NuxtLink>
          <button
            type="button"
            class="inline-flex min-h-11 items-center justify-center rounded-xl border border-zinc-200 bg-surface-card px-4 text-sm font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
            @click="openAddChapter(null)"
          >
            + Add Personal Note Page
          </button>
        </div>
      </header>

      <CourseTree
        :tree="tree"
        :competence="competence"
        :chapters="chapters"
        @add-chapter="openAddChapter"
      />
    </template>

    <UModal v-model:open="showNewChapterModal" title="New Personal Note Page">
      <template #body>
        <form class="space-y-4" @submit.prevent="handleCreateChapter">
          <div class="space-y-1.5">
            <label
              for="new-chapter-title"
              class="block text-sm font-medium text-zinc-800 dark:text-zinc-200"
            >
              Page Title
            </label>
            <UInput
              id="new-chapter-title"
              v-model="newChapterTitle"
              placeholder="e.g., My Pronunciation Reminders"
              size="lg"
              autofocus
              class="w-full"
            />
          </div>
          <p v-if="newChapterError" class="text-sm text-rose-600 dark:text-rose-400">
            {{ newChapterError }}
          </p>
          <div class="flex justify-end gap-2">
            <UButton
              type="button"
              variant="outline"
              color="neutral"
              class="min-h-11"
              @click="showNewChapterModal = false"
            >
              Cancel
            </UButton>
            <UButton
              type="submit"
              color="primary"
              class="min-h-11"
              :loading="isCreatingChapter"
            >
              Create Page
            </UButton>
          </div>
        </form>
      </template>
    </UModal>
  </div>
</template>
