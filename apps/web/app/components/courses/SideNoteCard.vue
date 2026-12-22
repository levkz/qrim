<script setup lang="ts">
import { ref, watch } from 'vue';
import ShortcutKbd from '../ui/ShortcutKbd.vue';

const props = defineProps<{
  noteId?: string;
  anchorId: string;
  content: string;
  archived?: boolean;
  editing?: boolean;
}>();

const emit = defineEmits<{
  save: [payload: { anchorId: string; content: string; noteId?: string }];
  delete: [noteId: string];
  editStart: [];
  editCancel: [];
}>();

const draft = ref(props.content);

watch(
  () => [props.content, props.editing] as const,
  ([nextContent]) => {
    draft.value = nextContent;
  },
);

function handleSave(): void {
  const trimmed = draft.value.trim();
  if (trimmed.length === 0) {
    return;
  }
  if (props.noteId !== undefined) {
    emit('save', { anchorId: props.anchorId, content: trimmed, noteId: props.noteId });
  } else {
    emit('save', { anchorId: props.anchorId, content: trimmed });
  }
}

function handleKeydown(event: KeyboardEvent): void {
  if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
    event.preventDefault();
    handleSave();
  } else if (event.key === 'Escape') {
    event.preventDefault();
    emit('editCancel');
  }
}
</script>

<template>
  <aside
    class="rounded-r-xl border border-zinc-200/80 border-l-4 border-l-note-personal bg-amber-50/35 p-3.5 dark:border-zinc-800 dark:border-l-note-personal dark:bg-amber-950/15"
    aria-label="Personal note"
  >
    <div class="mb-1.5 flex items-center justify-between gap-2">
      <div class="flex items-center gap-2">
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

    <div v-if="editing" class="flex flex-col gap-2.5">
      <textarea
        v-model="draft"
        rows="3"
        placeholder="Write your mnemonic or personal note..."
        class="w-full rounded-lg border border-zinc-300 bg-surface-card p-2.5 text-base leading-relaxed text-zinc-900 focus:border-accent-primary focus:outline-none dark:border-zinc-700 dark:text-zinc-100"
        @keydown="handleKeydown"
      />
      <div class="flex flex-wrap items-center justify-end gap-2">
        <button
          type="button"
          class="inline-flex min-h-11 items-center rounded-lg border border-zinc-300 bg-surface-card px-3 text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
          @click="emit('editCancel')"
        >
          Cancel
        </button>
        <button
          type="button"
          class="inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-accent-primary px-3.5 text-xs font-semibold text-white hover:opacity-90 dark:text-zinc-950"
          @click="handleSave"
        >
          <span>Save Note</span>
          <ShortcutKbd :keys="['Ctrl', 'Enter']" />
        </button>
      </div>
    </div>

    <p v-else class="text-sm leading-relaxed text-zinc-800 dark:text-zinc-200">
      {{ content }}
    </p>
  </aside>
</template>
