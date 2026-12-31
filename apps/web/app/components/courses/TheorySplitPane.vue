<script setup lang="ts">
import type { ProseMirrorNodeJson } from '@qrim/markdown';
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import QrimDocumentRenderer from '~/editor/QrimDocumentRenderer.vue';
import type { WordRefPayload } from '~/editor/types';
import ShortcutKbd from '../ui/ShortcutKbd.vue';
import SideNoteCard from './SideNoteCard.vue';

export type TheoryBlock = {
  id: string;
  heading?: string;
  body: string;
  examples?: ReadonlyArray<{ fr: string; en: string }>;
};

export type PersonalNoteItem = {
  id: string;
  anchorId: string;
  content: string;
  archived?: boolean;
};

export type CardTheoryFallback = {
  anchorId: string;
  prompt: string;
  answer: string;
  acceptedAnswers?: ReadonlyArray<string>;
  languageCode?: string;
};

const props = withDefaults(
  defineProps<{
    open: boolean;
    loading?: boolean;
    title: string;
    chapterTitle?: string;
    blocks?: ReadonlyArray<TheoryBlock>;
    compiledDoc?: ProseMirrorNodeJson | null;
    blockIds?: ReadonlyArray<string>;
    languageCode?: string;
    highlightedAnchorId?: string | null;
    notes: ReadonlyArray<PersonalNoteItem>;
    practiceCount?: number;
    editingNoteAnchorId?: string | null;
    showOpenChapter?: boolean;
    cardFallback?: CardTheoryFallback | null;
  }>(),
  {
    loading: false,
    blocks: () => [],
    compiledDoc: null,
    blockIds: () => [],
    languageCode: 'fr',
    highlightedAnchorId: null,
    practiceCount: 0,
    editingNoteAnchorId: null,
    showOpenChapter: true,
    cardFallback: null,
  },
);

const emit = defineEmits<{
  close: [];
  openChapter: [];
  practiceRule: [];
  saveNote: [payload: { anchorId: string; content: string; noteId?: string }];
  deleteNote: [noteId: string];
  startEditNote: [anchorId: string];
  cancelEditNote: [];
  selectWord: [payload: WordRefPayload];
}>();

const isDesktop = ref(true);

function updateViewport(): void {
  if (typeof window !== 'undefined') {
    isDesktop.value = window.innerWidth >= 1024;
  }
}

onMounted(() => {
  updateViewport();
  window.addEventListener('resize', updateViewport);
});

onBeforeUnmount(() => {
  if (typeof window !== 'undefined') {
    window.removeEventListener('resize', updateViewport);
  }
});

const knownBlockIds = computed(() => {
  const set = new Set<string>(props.blockIds);
  for (const b of props.blocks) {
    set.add(b.id);
  }
  if (props.cardFallback) {
    set.add(props.cardFallback.anchorId);
  }
  return set;
});

const orphanedNotes = computed(() =>
  props.notes.filter((n) => n.archived || !knownBlockIds.value.has(n.anchorId)),
);

function notesForBlock(blockId: string): ReadonlyArray<PersonalNoteItem> {
  return props.notes.filter((n) => !n.archived && n.anchorId === blockId);
}
</script>

<template>
  <!-- Desktop (>= 1024px): Persistent inline right split-pane (ADR-0014) -->
  <aside
    v-if="open && isDesktop"
    aria-label="Theory and personal notes"
    class="flex w-[42%] shrink-0 flex-col border-l border-zinc-200/80 bg-surface-subtle dark:border-zinc-800/80"
  >
    <div class="sticky top-0 z-10 flex items-center justify-between gap-2 border-b border-zinc-200/80 bg-surface-card px-4 py-2.5 dark:border-zinc-800/80">
      <div class="min-w-0">
        <p v-if="chapterTitle" class="truncate text-[11px] font-medium uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
          {{ chapterTitle }}
        </p>
        <h2 class="truncate text-sm font-semibold text-zinc-900 dark:text-zinc-100">
          {{ title }}
        </h2>
      </div>
      <div class="flex shrink-0 items-center gap-1.5">
        <button
          v-if="showOpenChapter && !cardFallback"
          type="button"
          class="inline-flex min-h-11 items-center rounded-lg px-2.5 text-xs font-medium text-accent-primary hover:bg-teal-50 dark:hover:bg-teal-950/40"
          @click="emit('openChapter')"
        >
          Open Full Chapter ↗
        </button>
        <button
          type="button"
          aria-label="Close theory pane"
          class="inline-flex min-h-11 min-w-11 items-center justify-center gap-1 rounded-lg px-2 text-sm text-zinc-600 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800"
          @click="emit('close')"
        >
          <span aria-hidden="true">✕</span>
          <ShortcutKbd keys="Esc" />
        </button>
      </div>
    </div>

    <div class="flex-1 space-y-5 overflow-y-auto p-4">
      <div v-if="loading" class="space-y-3" aria-busy="true">
        <div class="h-5 w-2/3 animate-pulse rounded bg-zinc-200 dark:bg-zinc-800" />
        <div class="h-20 w-full animate-pulse rounded bg-zinc-200 dark:bg-zinc-800" />
      </div>

      <!-- State: card_without_course_theory (ad-hoc deck card details + personal note) -->
      <template v-else-if="cardFallback">
        <section class="space-y-3 rounded-xl bg-surface-card p-4">
          <div class="flex items-start justify-between gap-2">
            <div>
              <p class="text-[11px] font-semibold uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
                Card Reference
              </p>
              <h3 class="mt-0.5 text-base font-semibold text-zinc-900 dark:text-zinc-100">
                {{ cardFallback.prompt }}
              </h3>
            </div>
            <button
              type="button"
              class="inline-flex min-h-11 shrink-0 items-center rounded-lg px-2.5 text-xs font-medium text-accent-primary hover:bg-teal-50 dark:hover:bg-teal-950/40"
              @click="emit('startEditNote', cardFallback.anchorId)"
            >
              + Add Personal Note
            </button>
          </div>

          <div class="rounded-lg bg-surface-subtle p-3 text-sm">
            <p class="font-medium text-zinc-900 dark:text-zinc-100">
              {{ cardFallback.answer }}
            </p>
            <p
              v-if="cardFallback.acceptedAnswers && cardFallback.acceptedAnswers.length > 0"
              class="mt-1 text-xs text-zinc-500 dark:text-zinc-400"
            >
              Accepted variants: {{ cardFallback.acceptedAnswers.join(', ') }}
            </p>
          </div>

          <SideNoteCard
            v-for="note in notesForBlock(cardFallback.anchorId)"
            :key="note.id"
            :note-id="note.id"
            :anchor-id="cardFallback.anchorId"
            :content="note.content"
            :language-code="cardFallback.languageCode ?? languageCode"
            :editing="editingNoteAnchorId === cardFallback.anchorId"
            @save="emit('saveNote', $event)"
            @delete="emit('deleteNote', $event)"
            @edit-start="emit('startEditNote', cardFallback.anchorId)"
            @edit-cancel="emit('cancelEditNote')"
            @select-word="emit('selectWord', $event)"
          />

          <SideNoteCard
            v-if="editingNoteAnchorId === cardFallback.anchorId && notesForBlock(cardFallback.anchorId).length === 0"
            :anchor-id="cardFallback.anchorId"
            content=""
            :editing="true"
            :language-code="cardFallback.languageCode ?? languageCode"
            @save="emit('saveNote', $event)"
            @edit-cancel="emit('cancelEditNote')"
          />
        </section>
      </template>

      <!-- Compiled ProseMirror Course Theory -->
      <template v-else-if="compiledDoc">
        <div class="rounded-xl bg-surface-card p-4">
          <QrimDocumentRenderer
            :doc="compiledDoc"
            :highlighted-block-id="highlightedAnchorId"
            :language-code="languageCode"
            :compact="true"
            :show-gutter-actions="true"
            @select-word="emit('selectWord', $event)"
            @add-note="emit('startEditNote', $event)"
          >
            <template #after-block="{ blockId }">
              <div class="space-y-2">
                <SideNoteCard
                  v-for="note in notesForBlock(blockId)"
                  :key="note.id"
                  :note-id="note.id"
                  :anchor-id="blockId"
                  :content="note.content"
                  :language-code="languageCode"
                  :editing="editingNoteAnchorId === blockId"
                  @save="emit('saveNote', $event)"
                  @delete="emit('deleteNote', $event)"
                  @edit-start="emit('startEditNote', blockId)"
                  @edit-cancel="emit('cancelEditNote')"
                  @select-word="emit('selectWord', $event)"
                />
                <SideNoteCard
                  v-if="editingNoteAnchorId === blockId && notesForBlock(blockId).length === 0"
                  :anchor-id="blockId"
                  content=""
                  :editing="true"
                  :language-code="languageCode"
                  @save="emit('saveNote', $event)"
                  @edit-cancel="emit('cancelEditNote')"
                />
              </div>
            </template>
          </QrimDocumentRenderer>
        </div>

        <div v-if="orphanedNotes.length > 0" class="space-y-2 border-t border-zinc-200 pt-4 dark:border-zinc-800">
          <p class="text-xs font-semibold uppercase tracking-wide text-zinc-500">
            Archived Notes from Earlier Edition
          </p>
          <SideNoteCard
            v-for="note in orphanedNotes"
            :key="note.id"
            :note-id="note.id"
            :anchor-id="note.anchorId"
            :content="note.content"
            :archived="true"
            :language-code="languageCode"
            @delete="emit('deleteNote', $event)"
          />
        </div>
      </template>

      <!-- Structured TheoryBlocks (mock / preview fallback) -->
      <template v-else>
        <section
          v-for="block in blocks"
          :key="block.id"
          :data-anchor-id="block.id"
          class="space-y-2.5 rounded-xl p-3 transition-colors"
          :class="
            highlightedAnchorId === block.id
              ? 'bg-teal-50/70 ring-2 ring-accent-primary/50 dark:bg-teal-950/30'
              : 'bg-surface-card'
          "
        >
          <div class="flex items-start justify-between gap-2">
            <h3 v-if="block.heading" class="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              {{ block.heading }}
            </h3>
            <button
              type="button"
              class="inline-flex min-h-11 shrink-0 items-center rounded-lg px-2.5 text-xs font-medium text-zinc-600 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800"
              @click="emit('startEditNote', block.id)"
            >
              + Add Note
            </button>
          </div>

          <p class="font-reading text-base leading-relaxed text-zinc-800 dark:text-zinc-200">
            {{ block.body }}
          </p>

          <ul v-if="block.examples && block.examples.length > 0" class="space-y-1 rounded-lg bg-surface-subtle p-2.5 text-sm">
            <li v-for="ex in block.examples" :key="ex.fr" class="flex flex-wrap items-baseline justify-between gap-2">
              <span class="font-medium text-zinc-900 dark:text-zinc-100">{{ ex.fr }}</span>
              <span class="text-xs text-zinc-500 dark:text-zinc-400">{{ ex.en }}</span>
            </li>
          </ul>

          <SideNoteCard
            v-for="note in notesForBlock(block.id)"
            :key="note.id"
            :note-id="note.id"
            :anchor-id="block.id"
            :content="note.content"
            :language-code="languageCode"
            :editing="editingNoteAnchorId === block.id"
            @save="emit('saveNote', $event)"
            @delete="emit('deleteNote', $event)"
            @edit-start="emit('startEditNote', block.id)"
            @edit-cancel="emit('cancelEditNote')"
          />

          <SideNoteCard
            v-if="editingNoteAnchorId === block.id && notesForBlock(block.id).length === 0"
            :anchor-id="block.id"
            content=""
            :editing="true"
            :language-code="languageCode"
            @save="emit('saveNote', $event)"
            @edit-cancel="emit('cancelEditNote')"
          />
        </section>

        <div v-if="orphanedNotes.length > 0" class="space-y-2 border-t border-zinc-200 pt-4 dark:border-zinc-800">
          <p class="text-xs font-semibold uppercase tracking-wide text-zinc-500">
            Archived Notes from Earlier Edition
          </p>
          <SideNoteCard
            v-for="note in orphanedNotes"
            :key="note.id"
            :note-id="note.id"
            :anchor-id="note.anchorId"
            :content="note.content"
            :archived="true"
            :language-code="languageCode"
            @delete="emit('deleteNote', $event)"
          />
        </div>
      </template>
    </div>

    <div
      v-if="practiceCount && practiceCount > 0"
      class="border-t border-zinc-200/80 bg-surface-card p-3 dark:border-zinc-800/80"
    >
      <button
        type="button"
        class="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-accent-primary px-4 text-sm font-semibold text-white hover:opacity-90 dark:text-zinc-950"
        @click="emit('practiceRule')"
      >
        <span>Practice This Rule ({{ practiceCount }} exercises)</span>
        <ShortcutKbd keys="p" />
      </button>
    </div>
  </aside>

  <!-- Mobile & Tablet (< 1024px): Swipeable Non-Modal Bottom Sheet (UDrawer) -->
  <UDrawer
    v-else-if="!isDesktop"
    :open="open"
    direction="bottom"
    :title="title"
    :description="chapterTitle"
    @update:open="(val: boolean) => { if (!val) emit('close'); }"
  >
    <template #content>
      <div class="flex max-h-[82vh] flex-col bg-surface-subtle">
        <div class="flex items-center justify-between border-b border-zinc-200/80 bg-surface-card px-4 py-3 dark:border-zinc-800">
          <div class="min-w-0">
            <p v-if="chapterTitle" class="truncate text-[11px] font-medium uppercase tracking-wide text-zinc-500">
              {{ chapterTitle }}
            </p>
            <h2 class="truncate text-base font-semibold text-zinc-900 dark:text-zinc-100">
              {{ title }}
            </h2>
          </div>
          <div class="flex shrink-0 items-center gap-1">
            <button
              v-if="showOpenChapter && !cardFallback"
              type="button"
              class="inline-flex min-h-11 items-center rounded-lg px-2.5 text-xs font-medium text-accent-primary"
              @click="emit('openChapter')"
            >
              Chapter ↗
            </button>
            <button
              type="button"
              aria-label="Close theory sheet"
              class="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg text-zinc-600 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800"
              @click="emit('close')"
            >
              ✕
            </button>
          </div>
        </div>

        <div class="flex-1 space-y-4 overflow-y-auto p-4">
          <div v-if="loading" class="space-y-3" aria-busy="true">
            <div class="h-5 w-2/3 animate-pulse rounded bg-zinc-200 dark:bg-zinc-800" />
            <div class="h-20 w-full animate-pulse rounded bg-zinc-200 dark:bg-zinc-800" />
          </div>

          <template v-else-if="cardFallback">
            <section class="space-y-3 rounded-xl bg-surface-card p-3.5">
              <div class="flex items-start justify-between gap-2">
                <div>
                  <p class="text-[11px] font-semibold uppercase tracking-wide text-zinc-500">
                    Card Reference
                  </p>
                  <h3 class="mt-0.5 text-base font-semibold text-zinc-900 dark:text-zinc-100">
                    {{ cardFallback.prompt }}
                  </h3>
                </div>
                <button
                  type="button"
                  class="inline-flex min-h-11 shrink-0 items-center rounded-lg px-2.5 text-xs font-medium text-accent-primary"
                  @click="emit('startEditNote', cardFallback.anchorId)"
                >
                  + Add Note
                </button>
              </div>
              <div class="rounded-lg bg-surface-subtle p-3 text-sm">
                <p class="font-medium text-zinc-900 dark:text-zinc-100">
                  {{ cardFallback.answer }}
                </p>
              </div>
              <SideNoteCard
                v-for="note in notesForBlock(cardFallback.anchorId)"
                :key="note.id"
                :note-id="note.id"
                :anchor-id="cardFallback.anchorId"
                :content="note.content"
                :editing="editingNoteAnchorId === cardFallback.anchorId"
                @save="emit('saveNote', $event)"
                @delete="emit('deleteNote', $event)"
                @edit-start="emit('startEditNote', cardFallback.anchorId)"
                @edit-cancel="emit('cancelEditNote')"
              />
              <SideNoteCard
                v-if="editingNoteAnchorId === cardFallback.anchorId && notesForBlock(cardFallback.anchorId).length === 0"
                :anchor-id="cardFallback.anchorId"
                content=""
                :editing="true"
                @save="emit('saveNote', $event)"
                @edit-cancel="emit('cancelEditNote')"
              />
            </section>
          </template>

          <template v-else-if="compiledDoc">
            <div class="rounded-xl bg-surface-card p-3.5">
              <QrimDocumentRenderer
                :doc="compiledDoc"
                :highlighted-block-id="highlightedAnchorId"
                :language-code="languageCode"
                :compact="true"
                :show-gutter-actions="true"
                @select-word="emit('selectWord', $event)"
                @add-note="emit('startEditNote', $event)"
              >
                <template #after-block="{ blockId }">
                  <div class="space-y-2">
                    <SideNoteCard
                      v-for="note in notesForBlock(blockId)"
                      :key="note.id"
                      :note-id="note.id"
                      :anchor-id="blockId"
                      :content="note.content"
                      :editing="editingNoteAnchorId === blockId"
                      @save="emit('saveNote', $event)"
                      @delete="emit('deleteNote', $event)"
                      @edit-start="emit('startEditNote', blockId)"
                      @edit-cancel="emit('cancelEditNote')"
                    />
                    <SideNoteCard
                      v-if="editingNoteAnchorId === blockId && notesForBlock(blockId).length === 0"
                      :anchor-id="blockId"
                      content=""
                      :editing="true"
                      @save="emit('saveNote', $event)"
                      @edit-cancel="emit('cancelEditNote')"
                    />
                  </div>
                </template>
              </QrimDocumentRenderer>
            </div>
          </template>

          <template v-else>
            <section
              v-for="block in blocks"
              :key="block.id"
              class="space-y-2.5 rounded-xl bg-surface-card p-3"
            >
              <div class="flex items-start justify-between gap-2">
                <h3 v-if="block.heading" class="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  {{ block.heading }}
                </h3>
                <button
                  type="button"
                  class="inline-flex min-h-11 shrink-0 items-center rounded-lg px-2.5 text-xs font-medium text-zinc-600 hover:bg-zinc-100 dark:text-zinc-300"
                  @click="emit('startEditNote', block.id)"
                >
                  + Add Note
                </button>
              </div>
              <p class="font-reading text-base leading-relaxed text-zinc-800 dark:text-zinc-200">
                {{ block.body }}
              </p>
              <SideNoteCard
                v-for="note in notesForBlock(block.id)"
                :key="note.id"
                :note-id="note.id"
                :anchor-id="block.id"
                :content="note.content"
                :editing="editingNoteAnchorId === block.id"
                @save="emit('saveNote', $event)"
                @delete="emit('deleteNote', $event)"
                @edit-start="emit('startEditNote', block.id)"
                @edit-cancel="emit('cancelEditNote')"
              />
              <SideNoteCard
                v-if="editingNoteAnchorId === block.id && notesForBlock(block.id).length === 0"
                :anchor-id="block.id"
                content=""
                :editing="true"
                @save="emit('saveNote', $event)"
                @edit-cancel="emit('cancelEditNote')"
              />
            </section>
          </template>
        </div>

        <div
          v-if="practiceCount && practiceCount > 0"
          class="border-t border-zinc-200/80 bg-surface-card p-3 dark:border-zinc-800/80"
        >
          <button
            type="button"
            class="inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-accent-primary px-4 text-sm font-semibold text-white dark:text-zinc-950"
            @click="emit('practiceRule')"
          >
            Practice This Rule ({{ practiceCount }} exercises)
          </button>
        </div>
      </div>
    </template>
  </UDrawer>
</template>
