<script setup lang="ts">
import type { ProseMirrorNodeJson } from '@qrim/markdown';
import { computed, ref } from 'vue';
import InlineExerciseRunner from '~/components/courses/InlineExerciseRunner.vue';
import SideNoteCard from '~/components/courses/SideNoteCard.vue';
import type { PersonalNoteItem } from '~/components/courses/TheorySplitPane.vue';
import ShortcutKbd from '~/components/ui/ShortcutKbd.vue';
import { useAnnotationBacklinks, useAnnotations } from '~/composables/use-annotations';
import { useTheoryNode } from '~/composables/use-courses';
import QrimDocumentRenderer from '~/editor/QrimDocumentRenderer.vue';
import type { ExerciseAttemptPayload } from '~/editor/types';
import { useKeyboardShortcuts } from '~/lib/shortcuts';

definePageMeta({
  layout: 'app',
});

const route = useRoute();
const slug = computed(() => {
  const param = route.params.slug;
  return Array.isArray(param) ? (param[0] ?? '') : (param ?? '');
});
const theorySlug = computed(() => {
  const param = route.params.theorySlug;
  return Array.isArray(param) ? (param[0] ?? '') : (param ?? '');
});

const { theory, isLoading, error, refresh } = useTheoryNode(slug, theorySlug);
const theoryId = computed(() => theory.value?.theory.id ?? '');

const { annotations, createAnnotation, updateAnnotation, deleteAnnotation } = useAnnotations(
  () => ({ targetType: 'theory' as const, targetId: theoryId.value }),
  () => theoryId.value.length > 0,
);
const { backlinks } = useAnnotationBacklinks('theory', theoryId);

const practiceMode = ref(route.query.practice === '1');
const editingBlockId = ref<string | null>(null);
const attemptedKeys = ref<ReadonlySet<string>>(new Set());

const compiledDoc = computed<ProseMirrorNodeJson>(() => {
  const raw = theory.value?.theory.compiledDoc as ProseMirrorNodeJson | undefined;
  return raw && typeof raw.type === 'string' ? raw : { type: 'doc', content: [] };
});

const knownBlockIds = computed(
  () => new Set((theory.value?.theory.blockIds ?? []).map((b) => b.blockId)),
);

const notes = computed<ReadonlyArray<PersonalNoteItem>>(() =>
  annotations.value
    .filter((a) => a.kind === 'note' && a.noteMarkdown !== null)
    .map((a) => ({
      id: a.id,
      anchorId: a.blockId ?? '',
      content: a.noteMarkdown ?? '',
    })),
);

const orphanedNotes = computed(() =>
  notes.value.filter((n) => n.anchorId.length === 0 || !knownBlockIds.value.has(n.anchorId)),
);

const bookmarkedBlockIds = computed(() =>
  annotations.value
    .filter((a) => a.kind === 'bookmark' && a.blockId)
    .map((a) => a.blockId as string),
);

function notesForBlock(blockId: string): ReadonlyArray<PersonalNoteItem> {
  return notes.value.filter((n) => n.anchorId === blockId);
}

async function handleSaveNote(payload: {
  anchorId: string;
  content: string;
  noteId?: string;
}): Promise<void> {
  if (!theoryId.value) {
    return;
  }
  if (payload.noteId) {
    await updateAnnotation(payload.noteId, { noteMarkdown: payload.content });
  } else {
    await createAnnotation({
      kind: 'note',
      targetType: 'theory',
      targetId: theoryId.value,
      blockId: payload.anchorId,
      noteMarkdown: payload.content,
    });
  }
  editingBlockId.value = null;
}

async function handleBookmarkBlock(blockId: string): Promise<void> {
  if (!theoryId.value) {
    return;
  }
  const existing = annotations.value.find((a) => a.kind === 'bookmark' && a.blockId === blockId);
  if (existing) {
    await deleteAnnotation(existing.id);
  } else {
    await createAnnotation({
      kind: 'bookmark',
      targetType: 'theory',
      targetId: theoryId.value,
      blockId,
    });
  }
}

function handleDrillAttempt(payload: ExerciseAttemptPayload): void {
  const next = new Set(attemptedKeys.value);
  next.add(payload.exerciseId);
  attemptedKeys.value = next;
}

function togglePractice(): void {
  if ((theory.value?.exercises.length ?? 0) > 0) {
    practiceMode.value = !practiceMode.value;
  }
}

useKeyboardShortcuts([
  {
    key: 'p',
    when: () => (theory.value?.exercises.length ?? 0) > 0,
    handler: () => togglePractice(),
  },
]);
</script>

<template>
  <div class="mx-auto max-w-3xl space-y-6">
    <div class="flex items-center justify-between gap-2">
      <NuxtLink
        :to="`/app/courses/${slug}`"
        class="inline-flex min-h-11 items-center text-sm font-medium text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
      >
        ← Course Outline
      </NuxtLink>
    </div>

    <div v-if="isLoading" class="max-w-2xl space-y-4" aria-busy="true">
      <div class="h-8 w-2/3 animate-pulse rounded bg-zinc-200 dark:bg-zinc-800" />
      <div class="h-40 animate-pulse rounded-2xl bg-zinc-200 dark:bg-zinc-800" />
    </div>

    <div
      v-else-if="error || !theory"
      class="max-w-2xl rounded-2xl border border-zinc-200/80 bg-surface-card p-6 text-center space-y-3 dark:border-zinc-800/80"
    >
      <p class="text-sm text-zinc-700 dark:text-zinc-300">
        {{ error ? error.message : 'Theory chapter not found.' }}
      </p>
      <UButton type="button" variant="outline" color="neutral" class="min-h-11" @click="refresh">
        Retry
      </UButton>
    </div>

    <template v-else>
      <article class="max-w-2xl rounded-2xl border border-zinc-200/80 bg-surface-card p-5 sm:p-8 space-y-6 dark:border-zinc-800/80">
        <header class="space-y-1 border-b border-zinc-200/70 pb-4 dark:border-zinc-800/70">
          <p class="text-xs font-semibold uppercase tracking-wider text-accent-primary">
            {{ theory.course.title }} · Grammar &amp; Theory
          </p>
          <h1 class="text-2xl font-semibold tracking-tight text-zinc-950 sm:text-3xl dark:text-zinc-50">
            {{ theory.theory.title }}
          </h1>
        </header>

        <QrimDocumentRenderer
          :doc="compiledDoc"
          :language-code="theory.course.targetLanguage"
          :bookmarked-block-ids="bookmarkedBlockIds"
          :show-gutter-actions="true"
          @add-note="(blockId) => { editingBlockId = blockId; }"
          @bookmark-block="handleBookmarkBlock"
        >
          <template #after-block="{ blockId }">
            <div class="space-y-2">
              <SideNoteCard
                v-for="note in notesForBlock(blockId)"
                :key="note.id"
                :note-id="note.id"
                :anchor-id="blockId"
                :content="note.content"
                :language-code="theory.course.targetLanguage"
                :editing="editingBlockId === blockId"
                @save="handleSaveNote"
                @delete="deleteAnnotation"
                @edit-start="editingBlockId = blockId"
                @edit-cancel="editingBlockId = null"
              />
              <SideNoteCard
                v-if="editingBlockId === blockId && notesForBlock(blockId).length === 0"
                :anchor-id="blockId"
                content=""
                :editing="true"
                :language-code="theory.course.targetLanguage"
                @save="handleSaveNote"
                @edit-cancel="editingBlockId = null"
              />
            </div>
          </template>
        </QrimDocumentRenderer>

        <section
          v-if="orphanedNotes.length > 0"
          class="space-y-3 border-t border-zinc-200/80 pt-5 dark:border-zinc-800/80"
        >
          <h2 class="text-xs font-semibold uppercase tracking-wider text-zinc-500">
            Archived Notes from Earlier Edition
          </h2>
          <SideNoteCard
            v-for="note in orphanedNotes"
            :key="note.id"
            :note-id="note.id"
            :anchor-id="note.anchorId"
            :content="note.content"
            :archived="true"
            :language-code="theory.course.targetLanguage"
            @delete="deleteAnnotation"
          />
        </section>

        <section
          v-if="theory.referencedByLessons.length > 0"
          class="space-y-2 border-t border-zinc-200/80 pt-4 dark:border-zinc-800/80"
        >
          <h2 class="text-xs font-semibold uppercase tracking-wider text-zinc-500">
            Referenced in Lessons
          </h2>
          <div class="flex flex-wrap gap-2">
            <NuxtLink
              v-for="refLesson in theory.referencedByLessons"
              :key="refLesson.id"
              :to="`/app/courses/${slug}/lessons/${refLesson.slug}`"
              class="inline-flex min-h-11 items-center rounded-lg border border-zinc-200 px-3 text-xs font-medium text-zinc-700 hover:border-accent-primary/50 dark:border-zinc-700 dark:text-zinc-200"
            >
              {{ refLesson.title }} →
            </NuxtLink>
          </div>
        </section>

        <section
          v-if="backlinks.length > 0"
          class="space-y-2 border-t border-zinc-200/80 pt-4 dark:border-zinc-800/80"
        >
          <h2 class="text-xs font-semibold uppercase tracking-wider text-zinc-500">
            Your Notes Linking Here
          </h2>
          <ul class="space-y-2">
            <li
              v-for="link in backlinks"
              :key="link.id"
              class="rounded-xl border border-zinc-200/70 bg-surface-subtle p-3 text-sm text-zinc-700 dark:border-zinc-800 dark:text-zinc-300"
            >
              {{ link.noteMarkdown }}
            </li>
          </ul>
        </section>
      </article>

      <!-- Targeted Practice Drills (Bidirectional Theory -> Practice) -->
      <section
        v-if="practiceMode && theory.exercises.length > 0"
        class="max-w-2xl space-y-4"
      >
        <div class="flex items-center justify-between">
          <h2 class="text-lg font-semibold text-zinc-950 dark:text-zinc-50">
            Targeted Rule Practice ({{ theory.exercises.length }})
          </h2>
          <button
            type="button"
            class="inline-flex min-h-11 items-center rounded-lg px-3 text-xs font-medium text-zinc-600 hover:bg-zinc-100 dark:text-zinc-300"
            @click="practiceMode = false"
          >
            Hide Drills
          </button>
        </div>

        <InlineExerciseRunner
          v-for="ex in theory.exercises"
          :key="ex.id"
          :exercise-key="ex.exerciseKey"
          :spec="ex.spec"
          :language-code="theory.course.targetLanguage"
          :lesson-title="ex.lessonTitle"
          :completed="attemptedKeys.has(ex.exerciseKey)"
          @attempt="handleDrillAttempt"
        />
      </section>

      <!-- Sticky Footer Bar: Practice This Rule -->
      <footer
        v-if="theory.exercises.length > 0"
        class="sticky bottom-3 z-10 max-w-2xl rounded-2xl border border-zinc-200/80 bg-surface-card p-3 shadow-sm dark:border-zinc-800/80"
      >
        <button
          type="button"
          class="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-accent-primary px-4 text-sm font-semibold text-white hover:opacity-90 dark:text-zinc-950"
          @click="togglePractice"
        >
          <span>
            {{ practiceMode ? 'Hide Rule Drills' : `Practice This Rule (${theory.exercises.length} exercises)` }}
          </span>
          <ShortcutKbd keys="p" />
        </button>
      </footer>
    </template>
  </div>
</template>
