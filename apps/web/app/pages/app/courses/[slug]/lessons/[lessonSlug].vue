<script setup lang="ts">
import type { ProseMirrorNodeJson } from '@qrim/markdown';
import { computed, ref } from 'vue';
import SideNoteCard from '~/components/courses/SideNoteCard.vue';
import TheorySplitPane, { type PersonalNoteItem } from '~/components/courses/TheorySplitPane.vue';
import ShortcutKbd from '~/components/ui/ShortcutKbd.vue';
import { useAnnotations } from '~/composables/use-annotations';
import { useCourseLesson, useCourseTree, useTheoryNode } from '~/composables/use-courses';
import QrimDocumentRenderer from '~/editor/QrimDocumentRenderer.vue';
import type { ExerciseAttemptPayload, TheoryRefPayload, WordRefPayload } from '~/editor/types';
import { useKeyboardShortcuts } from '~/lib/shortcuts';

definePageMeta({
  layout: 'app',
});

const route = useRoute();
const router = useRouter();

const slug = computed(() => {
  const param = route.params.slug;
  return Array.isArray(param) ? (param[0] ?? '') : (param ?? '');
});
const lessonSlug = computed(() => {
  const param = route.params.lessonSlug;
  return Array.isArray(param) ? (param[0] ?? '') : (param ?? '');
});

const { competence } = useCourseTree(slug);
const { lesson, isLoading, error, isSavingProgress, recordProgress, refresh } = useCourseLesson(
  slug,
  lessonSlug,
);

const lessonId = computed(() => lesson.value?.lesson.id ?? '');
const {
  annotations: lessonAnnotations,
  createAnnotation: createLessonAnnotation,
  updateAnnotation: updateLessonAnnotation,
  deleteAnnotation: deleteLessonAnnotation,
} = useAnnotations(
  () => ({ targetType: 'lesson' as const, targetId: lessonId.value }),
  () => lessonId.value.length > 0,
);

const attemptedIds = ref<ReadonlySet<string>>(new Set());
const completedMessage = ref<string | null>(null);
const editingBlockId = ref<string | null>(null);
const selectedWord = ref<WordRefPayload | null>(null);

// TheorySplitPane state (ADR-0014: non-modal, preserves lesson & exercise state)
const splitOpen = ref(false);
const activeTheorySlug = ref('');
const highlightedTheoryAnchor = ref<string | null>(null);
const editingTheoryAnchorId = ref<string | null>(null);

const { theory: activeTheory, isLoading: isTheoryLoading } = useTheoryNode(slug, activeTheorySlug);
const activeTheoryId = computed(() => activeTheory.value?.theory.id ?? '');
const {
  annotations: theoryAnnotations,
  createAnnotation: createTheoryAnnotation,
  updateAnnotation: updateTheoryAnnotation,
  deleteAnnotation: deleteTheoryAnnotation,
} = useAnnotations(
  () => ({ targetType: 'theory' as const, targetId: activeTheoryId.value }),
  () => splitOpen.value && activeTheoryId.value.length > 0,
);

const compiledDoc = computed<ProseMirrorNodeJson>(() => {
  const raw = lesson.value?.lesson.compiledDoc as ProseMirrorNodeJson | undefined;
  return raw && typeof raw.type === 'string' ? raw : { type: 'doc', content: [] };
});

const knownBlockIds = computed(
  () => new Set((lesson.value?.lesson.blockIds ?? []).map((b) => b.blockId)),
);

const lessonNotes = computed<ReadonlyArray<PersonalNoteItem>>(() =>
  lessonAnnotations.value
    .filter((a) => a.kind === 'note' && a.noteMarkdown !== null)
    .map((a) => ({
      id: a.id,
      anchorId: a.blockId ?? '',
      content: a.noteMarkdown ?? '',
    })),
);

const orphanedLessonNotes = computed(() =>
  lessonNotes.value.filter((n) => n.anchorId.length === 0 || !knownBlockIds.value.has(n.anchorId)),
);

const bookmarkedBlockIds = computed(() =>
  lessonAnnotations.value
    .filter((a) => a.kind === 'bookmark' && a.blockId)
    .map((a) => a.blockId as string),
);

function notesForBlock(blockId: string): ReadonlyArray<PersonalNoteItem> {
  return lessonNotes.value.filter((n) => n.anchorId === blockId);
}

const persistedAttempted = computed(() => {
  const found = competence.value?.lessons.find((l) => l.lessonSlug === lessonSlug.value);
  return found?.attemptedExerciseIds ?? [];
});

const allAttemptedIds = computed(() => {
  const set = new Set<string>(persistedAttempted.value);
  for (const id of attemptedIds.value) {
    set.add(id);
  }
  return Array.from(set);
});

const totalExercises = computed(() => lesson.value?.exercises.length ?? 0);
const triedExercisesCount = computed(() => allAttemptedIds.value.length);
const readyToComplete = computed(
  () => totalExercises.value === 0 || triedExercisesCount.value >= totalExercises.value,
);

function parseTheoryRef(refStr: string): { slug: string; anchor: string | null } {
  const cleaned = refStr.replace(/^theory\//, '');
  const [rawSlug, rawAnchor] = cleaned.split('#');
  return {
    slug: rawSlug ?? '',
    anchor: rawAnchor ?? null,
  };
}

function handleOpenTheory(payload: TheoryRefPayload): void {
  if (!payload.ref) {
    return;
  }
  const parsed = parseTheoryRef(payload.ref);
  if (parsed.slug.length > 0) {
    activeTheorySlug.value = parsed.slug;
    highlightedTheoryAnchor.value = parsed.anchor;
    splitOpen.value = true;
  }
}

function toggleDefaultTheory(): void {
  if (splitOpen.value) {
    splitOpen.value = false;
    return;
  }
  const firstRef = lesson.value?.linkedTheoryNodes[0]?.slug ?? lesson.value?.lesson.theoryRefs[0];
  if (firstRef) {
    const parsed = parseTheoryRef(firstRef);
    activeTheorySlug.value = parsed.slug;
    highlightedTheoryAnchor.value = parsed.anchor;
    splitOpen.value = true;
  }
}

async function handleExerciseAttempt(payload: ExerciseAttemptPayload): Promise<void> {
  const next = new Set(attemptedIds.value);
  next.add(payload.exerciseId);
  attemptedIds.value = next;
  await recordProgress({
    attemptedExerciseIds: allAttemptedIds.value,
    walkthroughCompleted: false,
    enrollSrs: false,
  });
}

async function handleCompleteLesson(): Promise<void> {
  const res = await recordProgress({
    attemptedExerciseIds: allAttemptedIds.value,
    walkthroughCompleted: true,
    enrollSrs: true,
  });
  completedMessage.value =
    res.enrolledCardCount > 0
      ? `Lesson marked Covered · ${res.enrolledCardCount} cards enrolled in Today's SRS.`
      : 'Lesson marked Covered.';
}

async function handleBookmarkBlock(blockId: string): Promise<void> {
  if (!lessonId.value) {
    return;
  }
  const existing = lessonAnnotations.value.find(
    (a) => a.kind === 'bookmark' && a.blockId === blockId,
  );
  if (existing) {
    await deleteLessonAnnotation(existing.id);
  } else {
    await createLessonAnnotation({
      kind: 'bookmark',
      targetType: 'lesson',
      targetId: lessonId.value,
      blockId,
    });
  }
}

async function handleSaveLessonNote(payload: {
  anchorId: string;
  content: string;
  noteId?: string;
}): Promise<void> {
  if (!lessonId.value) {
    return;
  }
  if (payload.noteId) {
    await updateLessonAnnotation(payload.noteId, { noteMarkdown: payload.content });
  } else {
    await createLessonAnnotation({
      kind: 'note',
      targetType: 'lesson',
      targetId: lessonId.value,
      blockId: payload.anchorId,
      noteMarkdown: payload.content,
    });
  }
  editingBlockId.value = null;
}

const theoryNotes = computed<ReadonlyArray<PersonalNoteItem>>(() =>
  theoryAnnotations.value
    .filter((a) => a.kind === 'note' && a.noteMarkdown !== null)
    .map((a) => ({
      id: a.id,
      anchorId: a.blockId ?? '',
      content: a.noteMarkdown ?? '',
    })),
);

async function handleSaveTheoryNote(payload: {
  anchorId: string;
  content: string;
  noteId?: string;
}): Promise<void> {
  if (!activeTheoryId.value) {
    return;
  }
  if (payload.noteId) {
    await updateTheoryAnnotation(payload.noteId, { noteMarkdown: payload.content });
  } else {
    await createTheoryAnnotation({
      kind: 'note',
      targetType: 'theory',
      targetId: activeTheoryId.value,
      blockId: payload.anchorId,
      noteMarkdown: payload.content,
    });
  }
  editingTheoryAnchorId.value = null;
}

function handleSelectWord(payload: WordRefPayload): void {
  selectedWord.value = payload;
}

useKeyboardShortcuts([
  {
    key: '/',
    ctrlOrMeta: true,
    allowInInput: true,
    handler: () => toggleDefaultTheory(),
  },
  {
    key: 'Escape',
    allowInInput: true,
    when: () => splitOpen.value,
    handler: () => {
      splitOpen.value = false;
    },
  },
]);
</script>

<template>
  <div
    class="mx-auto transition-[max-width] duration-200"
    :class="splitOpen ? 'max-w-6xl' : 'max-w-4xl'"
  >
    <div class="flex flex-col gap-6 lg:flex-row lg:items-start">
      <!-- Lesson Reading Canvas -->
      <div class="min-w-0 flex-1 space-y-6">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <NuxtLink
            :to="`/app/courses/${slug}`"
            class="inline-flex min-h-11 items-center text-sm font-medium text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
          >
            ← Course Outline
          </NuxtLink>

          <button
            v-if="lesson && (lesson.linkedTheoryNodes.length > 0 || lesson.lesson.theoryRefs.length > 0)"
            type="button"
            class="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-zinc-200 bg-surface-card px-3 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
            @click="toggleDefaultTheory"
          >
            <span>Why? Grammar</span>
            <ShortcutKbd :keys="['Ctrl', '/']" />
          </button>
        </div>

        <div v-if="isLoading" class="max-w-2xl space-y-4" aria-busy="true">
          <div class="h-8 w-2/3 animate-pulse rounded bg-zinc-200 dark:bg-zinc-800" />
          <div class="h-24 animate-pulse rounded-xl bg-zinc-200 dark:bg-zinc-800" />
          <div class="h-40 animate-pulse rounded-xl bg-zinc-200 dark:bg-zinc-800" />
        </div>

        <div
          v-else-if="error || !lesson"
          class="max-w-2xl rounded-2xl border border-zinc-200/80 bg-surface-card p-6 text-center space-y-3 dark:border-zinc-800/80"
        >
          <p class="text-sm text-zinc-700 dark:text-zinc-300">
            {{ error ? error.message : 'Lesson not found.' }}
          </p>
          <UButton type="button" variant="outline" color="neutral" class="min-h-11" @click="refresh">
            Retry
          </UButton>
        </div>

        <template v-else>
          <!-- Word Gloss Popover Card -->
          <div
            v-if="selectedWord"
            class="flex max-w-2xl items-center justify-between gap-3 rounded-xl border border-teal-500/40 bg-teal-50/60 px-4 py-3 text-sm dark:bg-teal-950/30"
          >
            <div>
              <span class="font-semibold text-zinc-900 dark:text-zinc-100">{{ selectedWord.label }}</span>
              <span v-if="selectedWord.sense" class="ml-2 text-xs text-zinc-600 dark:text-zinc-400">
                Lexicon ref: {{ selectedWord.sense }}
              </span>
            </div>
            <button
              type="button"
              aria-label="Dismiss word gloss"
              class="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg text-zinc-500 hover:bg-zinc-200/50"
              @click="selectedWord = null"
            >
              ✕
            </button>
          </div>

          <article class="max-w-2xl rounded-2xl border border-zinc-200/80 bg-surface-card p-5 sm:p-8 space-y-6 dark:border-zinc-800/80">
            <header class="space-y-1 border-b border-zinc-200/70 pb-4 dark:border-zinc-800/70">
              <p class="text-xs font-semibold uppercase tracking-wider text-accent-primary">
                {{ lesson.unit.title }}
              </p>
              <h1 class="text-2xl font-semibold tracking-tight text-zinc-950 sm:text-3xl dark:text-zinc-50">
                {{ lesson.lesson.title }}
              </h1>
            </header>

            <QrimDocumentRenderer
              :doc="compiledDoc"
              :language-code="lesson.course.targetLanguage"
              :bookmarked-block-ids="bookmarkedBlockIds"
              :show-gutter-actions="true"
              @open-theory="handleOpenTheory"
              @add-note="(blockId) => { editingBlockId = blockId; }"
              @bookmark-block="handleBookmarkBlock"
              @exercise-attempt="handleExerciseAttempt"
              @select-word="handleSelectWord"
            >
              <template #after-block="{ blockId }">
                <div class="space-y-2">
                  <SideNoteCard
                    v-for="note in notesForBlock(blockId)"
                    :key="note.id"
                    :note-id="note.id"
                    :anchor-id="blockId"
                    :content="note.content"
                    :language-code="lesson.course.targetLanguage"
                    :editing="editingBlockId === blockId"
                    @save="handleSaveLessonNote"
                    @delete="deleteLessonAnnotation"
                    @edit-start="editingBlockId = blockId"
                    @edit-cancel="editingBlockId = null"
                    @select-word="handleSelectWord"
                  />
                  <SideNoteCard
                    v-if="editingBlockId === blockId && notesForBlock(blockId).length === 0"
                    :anchor-id="blockId"
                    content=""
                    :editing="true"
                    :language-code="lesson.course.targetLanguage"
                    @save="handleSaveLessonNote"
                    @edit-cancel="editingBlockId = null"
                  />
                </div>
              </template>
            </QrimDocumentRenderer>

            <!-- Orphaned Notes Fallback (Spec 03 / ADR-0014) -->
            <section
              v-if="orphanedLessonNotes.length > 0"
              class="space-y-3 border-t border-zinc-200/80 pt-5 dark:border-zinc-800/80"
            >
              <h2 class="text-xs font-semibold uppercase tracking-wider text-zinc-500">
                Archived Notes from Earlier Edition
              </h2>
              <SideNoteCard
                v-for="note in orphanedLessonNotes"
                :key="note.id"
                :note-id="note.id"
                :anchor-id="note.anchorId"
                :content="note.content"
                :archived="true"
                :language-code="lesson.course.targetLanguage"
                @delete="deleteLessonAnnotation"
              />
            </section>
          </article>

          <!-- Lesson Completion Footer -->
          <footer class="max-w-2xl rounded-2xl border border-zinc-200/80 bg-surface-card p-5 space-y-3 dark:border-zinc-800/80">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <p v-if="totalExercises > 0" class="text-sm text-zinc-600 dark:text-zinc-400">
                {{ Math.min(triedExercisesCount, totalExercises) }} of {{ totalExercises }} exercises tried
              </p>
              <p v-else class="text-sm text-zinc-600 dark:text-zinc-400">
                Walkthrough ready to complete
              </p>
            </div>

            <p
              v-if="completedMessage"
              class="rounded-xl bg-emerald-500/15 px-3.5 py-2.5 text-sm font-medium text-emerald-800 dark:text-emerald-300"
            >
              {{ completedMessage }}
            </p>

            <div class="flex flex-wrap items-center gap-3">
              <UButton
                type="button"
                color="primary"
                size="lg"
                class="min-h-11 font-semibold"
                :variant="readyToComplete ? 'solid' : 'outline'"
                :loading="isSavingProgress"
                @click="handleCompleteLesson"
              >
                Complete Lesson &amp; Enroll Cards in Today's SRS
              </UButton>
              <NuxtLink
                v-if="completedMessage"
                to="/app/study/today"
                class="inline-flex min-h-11 items-center rounded-xl border border-zinc-200 px-4 text-sm font-medium text-zinc-800 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-200"
              >
                Study Today's Queue →
              </NuxtLink>
            </div>
          </footer>
        </template>
      </div>

      <!-- Non-Modal Bidirectional TheorySplitPane (ADR-0014) -->
      <TheorySplitPane
        :open="splitOpen"
        :loading="isTheoryLoading"
        :title="activeTheory?.theory.title ?? 'Grammar & Theory'"
        :chapter-title="lesson?.course.title"
        :compiled-doc="(activeTheory?.theory.compiledDoc as ProseMirrorNodeJson | undefined) ?? null"
        :block-ids="(activeTheory?.theory.blockIds ?? []).map((b) => b.blockId)"
        :language-code="lesson?.course.targetLanguage ?? 'fr'"
        :highlighted-anchor-id="highlightedTheoryAnchor"
        :notes="theoryNotes"
        :practice-count="activeTheory?.exercises.length ?? 0"
        :editing-note-anchor-id="editingTheoryAnchorId"
        @close="splitOpen = false"
        @open-chapter="router.push(`/app/courses/${slug}/theory/${activeTheorySlug}`)"
        @practice-rule="router.push(`/app/courses/${slug}/theory/${activeTheorySlug}?practice=1`)"
        @save-note="handleSaveTheoryNote"
        @delete-note="deleteTheoryAnnotation"
        @start-edit-note="(anchorId) => { editingTheoryAnchorId = anchorId; }"
        @cancel-edit-note="editingTheoryAnchorId = null"
        @select-word="handleSelectWord"
      />
    </div>
  </div>
</template>
