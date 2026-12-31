<script setup lang="ts">
import { type ProseMirrorNodeJson, markdownToProseMirrorDoc } from '@qrim/markdown';
import { computed, ref, watch } from 'vue';
import { useCourseChapters } from '~/composables/use-annotations';
import { useCourseTree } from '~/composables/use-courses';
import QrimDocumentRenderer from '~/editor/QrimDocumentRenderer.vue';
import QrimNoteEditor from '~/editor/QrimNoteEditor.vue';

definePageMeta({
  layout: 'app',
});

const route = useRoute();
const router = useRouter();
const slug = computed(() => {
  const param = route.params.slug;
  return Array.isArray(param) ? (param[0] ?? '') : (param ?? '');
});
const chapterId = computed(() => {
  const param = route.params.chapterId;
  return Array.isArray(param) ? (param[0] ?? '') : (param ?? '');
});

const { tree } = useCourseTree(slug, { includeCompetence: false });
const courseId = computed(() => tree.value?.course.id ?? '');
const { chapters, isLoading, error, updateChapter, deleteChapter } = useCourseChapters(
  courseId,
  () => courseId.value.length > 0,
);

const chapter = computed(() => chapters.value.find((ch) => ch.id === chapterId.value) ?? null);
const isEditing = ref(false);
const titleDraft = ref('');
const markdownDraft = ref('');
const saveError = ref<string | null>(null);
const isSaving = ref(false);

watch(
  chapter,
  (next) => {
    if (next) {
      titleDraft.value = next.title;
      markdownDraft.value = next.markdownSource;
    }
  },
  { immediate: true },
);

const renderedDoc = computed<ProseMirrorNodeJson>(() => {
  if (!chapter.value) {
    return markdownToProseMirrorDoc('').doc;
  }
  const compiled = chapter.value.compiledDoc as unknown as ProseMirrorNodeJson | undefined;
  if (compiled && typeof compiled.type === 'string') {
    return compiled;
  }
  return markdownToProseMirrorDoc(chapter.value.markdownSource).doc;
});

async function handleSave(markdown: string): Promise<void> {
  if (!chapter.value) {
    return;
  }
  isSaving.value = true;
  saveError.value = null;
  try {
    await updateChapter(chapter.value.id, {
      title: titleDraft.value.trim() || chapter.value.title,
      markdownSource: markdown,
    });
    isEditing.value = false;
  } catch (err) {
    saveError.value = err instanceof Error ? err.message : 'Failed to save personal chapter.';
  } finally {
    isSaving.value = false;
  }
}

async function handleDelete(): Promise<void> {
  if (!chapter.value) {
    return;
  }
  await deleteChapter(chapter.value.id);
  await router.push(`/app/courses/${slug.value}`);
}
</script>

<template>
  <div class="mx-auto max-w-2xl space-y-6">
    <div class="flex items-center justify-between gap-2">
      <NuxtLink
        :to="`/app/courses/${slug}`"
        class="inline-flex min-h-11 items-center text-sm font-medium text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
      >
        ← Back to Course
      </NuxtLink>
      <span class="rounded-full border border-note-personal bg-amber-100/70 px-2.5 py-0.5 text-xs font-medium text-amber-900 dark:bg-amber-900/40 dark:text-amber-200">
        Personal Note Page
      </span>
    </div>

    <div v-if="isLoading" class="space-y-3" aria-busy="true">
      <div class="h-8 w-2/3 animate-pulse rounded bg-zinc-200 dark:bg-zinc-800" />
      <div class="h-40 animate-pulse rounded-2xl bg-zinc-200 dark:bg-zinc-800" />
    </div>

    <div
      v-else-if="error || !chapter"
      class="rounded-2xl border border-zinc-200/80 bg-surface-card p-6 text-center space-y-3 dark:border-zinc-800/80"
    >
      <p class="text-sm text-zinc-700 dark:text-zinc-300">
        {{ error ? error.message : 'Personal notebook page not found.' }}
      </p>
    </div>

    <article
      v-else
      class="rounded-2xl border border-zinc-200/80 border-l-4 border-l-note-personal bg-surface-card p-6 space-y-5 dark:border-zinc-800/80 dark:border-l-note-personal"
    >
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div v-if="isEditing" class="flex-1">
          <UInput v-model="titleDraft" size="lg" class="w-full" />
        </div>
        <h1 v-else class="text-2xl font-semibold tracking-tight text-zinc-950 dark:text-zinc-50">
          {{ chapter.title }}
        </h1>

        <div v-if="!isEditing" class="flex items-center gap-2">
          <UButton
            type="button"
            variant="outline"
            color="neutral"
            class="min-h-11"
            @click="isEditing = true"
          >
            Edit Page
          </UButton>
          <UButton
            type="button"
            variant="ghost"
            color="error"
            class="min-h-11"
            @click="handleDelete"
          >
            Delete
          </UButton>
        </div>
      </div>

      <p v-if="saveError" class="text-sm text-rose-600 dark:text-rose-400">
        {{ saveError }}
      </p>

      <QrimNoteEditor
        v-if="isEditing"
        v-model="markdownDraft"
        :autofocus="true"
        :disabled="isSaving"
        save-label="Save Page"
        @save="handleSave"
        @cancel="isEditing = false"
      />

      <QrimDocumentRenderer
        v-else
        :doc="renderedDoc"
        :show-gutter-actions="false"
        :language-code="tree?.course.targetLanguage ?? 'fr'"
      />
    </article>
  </div>
</template>
