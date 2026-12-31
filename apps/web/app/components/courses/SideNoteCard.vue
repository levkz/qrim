<script setup lang="ts">
import { markdownToProseMirrorDoc } from '@qrim/markdown';
import { computed, ref, watch } from 'vue';
import QrimDocumentRenderer from '~/editor/QrimDocumentRenderer.vue';
import QrimNoteEditor from '~/editor/QrimNoteEditor.vue';
import type { WordRefPayload } from '~/editor/types';

const props = withDefaults(
  defineProps<{
    noteId?: string;
    anchorId: string;
    content: string;
    archived?: boolean;
    editing?: boolean;
    languageCode?: string;
  }>(),
  {
    archived: false,
    editing: false,
    languageCode: 'fr',
  },
);

const emit = defineEmits<{
  save: [payload: { anchorId: string; content: string; noteId?: string }];
  delete: [noteId: string];
  editStart: [];
  editCancel: [];
  selectWord: [payload: WordRefPayload];
}>();

const draft = ref(props.content);

watch(
  () => [props.content, props.editing] as const,
  ([nextContent]) => {
    draft.value = nextContent;
  },
);

const renderedDoc = computed(() => markdownToProseMirrorDoc(props.content || '').doc);

function handleSave(markdown: string): void {
  const trimmed = markdown.trim();
  if (trimmed.length === 0) {
    return;
  }
  if (props.noteId !== undefined) {
    emit('save', { anchorId: props.anchorId, content: trimmed, noteId: props.noteId });
  } else {
    emit('save', { anchorId: props.anchorId, content: trimmed });
  }
}
</script>

<template>
  <aside
    class="rounded-r-xl border border-zinc-200/80 border-l-4 border-l-note-personal bg-amber-50/35 p-3.5 dark:border-zinc-800 dark:border-l-note-personal dark:bg-amber-950/15"
    aria-label="Personal note"
  >
    <div class="mb-1.5 flex items-center justify-between gap-2">
      <div class="flex flex-wrap items-center gap-2">
        <span class="text-xs font-semibold uppercase tracking-wide text-amber-800 dark:text-amber-300">
          My Note
        </span>
        <span
          v-if="archived"
          class="rounded-full bg-amber-200/70 px-2 py-0.5 text-[11px] font-medium text-amber-900 dark:bg-amber-900/50 dark:text-amber-200"
        >
          Archived Notes from Earlier Edition
        </span>
      </div>

      <div v-if="!editing" class="flex items-center gap-1">
        <button
          type="button"
          class="inline-flex min-h-11 items-center rounded-lg px-2.5 text-xs font-medium text-zinc-600 hover:bg-zinc-200/60 hover:text-zinc-900 focus-visible:outline-2 focus-visible:outline-accent-primary dark:text-zinc-300 dark:hover:bg-zinc-800"
          @click="emit('editStart')"
        >
          Edit
        </button>
        <button
          v-if="noteId"
          type="button"
          aria-label="Delete personal note"
          class="inline-flex min-h-11 items-center rounded-lg px-2.5 text-xs font-medium text-rose-600 hover:bg-rose-100/70 focus-visible:outline-2 focus-visible:outline-accent-primary dark:text-rose-400 dark:hover:bg-rose-950/40"
          @click="emit('delete', noteId)"
        >
          Delete
        </button>
      </div>
    </div>

    <QrimNoteEditor
      v-if="editing"
      v-model="draft"
      :autofocus="true"
      placeholder="Write your mnemonic or personal note..."
      save-label="Save Note"
      @save="handleSave"
      @cancel="emit('editCancel')"
    />

    <QrimDocumentRenderer
      v-else
      :doc="renderedDoc"
      :compact="true"
      :show-gutter-actions="false"
      :language-code="languageCode"
      @select-word="emit('selectWord', $event)"
    />
  </aside>
</template>
