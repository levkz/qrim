<script setup lang="ts">
import { markdownToProseMirrorDoc, proseMirrorDocToMarkdown } from '@qrim/markdown';
import { Editor, EditorContent } from '@tiptap/vue-3';
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue';
import ShortcutKbd from '~/components/ui/ShortcutKbd.vue';
import {
  createQrimNoteExtensions,
  proseMirrorJsonToTipTap,
  tipTapJsonToProseMirror,
} from './extensions';
import { sanitizeUrl } from './types';

const props = withDefaults(
  defineProps<{
    modelValue: string;
    placeholder?: string;
    disabled?: boolean;
    autofocus?: boolean;
    saveLabel?: string;
    showActions?: boolean;
  }>(),
  {
    placeholder: 'Write your mnemonic or personal note...',
    disabled: false,
    autofocus: false,
    saveLabel: 'Save Note',
    showActions: true,
  },
);

const emit = defineEmits<{
  'update:modelValue': [markdown: string];
  save: [markdown: string];
  cancel: [];
}>();

const editor = shallowRef<Editor | null>(null);
const lastSerializedMarkdown = ref(props.modelValue);

const activePopover = ref<'none' | 'link' | 'word'>('none');
const linkUrlDraft = ref('');
const linkError = ref('');
const wordLabelDraft = ref('');
const wordSenseDraft = ref('');
const linkInputRef = ref<HTMLInputElement | null>(null);
const wordInputRef = ref<HTMLInputElement | null>(null);

const isBoldActive = computed(() => editor.value?.isActive('bold') ?? false);
const isItalicActive = computed(() => editor.value?.isActive('italic') ?? false);
const isCodeActive = computed(() => editor.value?.isActive('code') ?? false);
const isBulletListActive = computed(() => editor.value?.isActive('bulletList') ?? false);
const isLinkActive = computed(() => editor.value?.isActive('link') ?? false);

function serializeCurrentEditor(): string {
  const instance = editor.value;
  if (!instance) {
    return lastSerializedMarkdown.value;
  }
  const pureDoc = tipTapJsonToProseMirror(instance.getJSON());
  return proseMirrorDocToMarkdown(pureDoc).replace(/\n$/, '');
}

function handleSave(): void {
  if (props.disabled) {
    return;
  }
  const markdown = serializeCurrentEditor();
  lastSerializedMarkdown.value = markdown;
  emit('update:modelValue', markdown);
  emit('save', markdown);
}

function handleCancel(): void {
  if (activePopover.value !== 'none') {
    activePopover.value = 'none';
    editor.value?.commands.focus();
    return;
  }
  emit('cancel');
}

function toggleBold(): void {
  editor.value?.chain().focus().toggleBold().run();
}

function toggleItalic(): void {
  editor.value?.chain().focus().toggleItalic().run();
}

function toggleCode(): void {
  editor.value?.chain().focus().toggleCode().run();
}

function toggleBulletList(): void {
  editor.value?.chain().focus().toggleBulletList().run();
}

function openLinkBar(): void {
  if (activePopover.value === 'link') {
    activePopover.value = 'none';
    return;
  }
  const currentHref = editor.value?.getAttributes('link')?.href;
  linkUrlDraft.value = typeof currentHref === 'string' ? currentHref : '';
  linkError.value = '';
  activePopover.value = 'link';
  void nextTick(() => linkInputRef.value?.focus());
}

function applyLink(): void {
  const trimmed = linkUrlDraft.value.trim();
  if (trimmed.length === 0) {
    editor.value?.chain().focus().unsetLink().run();
    activePopover.value = 'none';
    return;
  }
  const safe = sanitizeUrl(trimmed);
  if (!safe) {
    linkError.value = 'Enter a valid http://, https://, or relative link.';
    return;
  }
  editor.value?.chain().focus().extendMarkRange('link').setLink({ href: safe }).run();
  activePopover.value = 'none';
}

function removeLink(): void {
  editor.value?.chain().focus().unsetLink().run();
  activePopover.value = 'none';
}

function openWordBar(): void {
  if (activePopover.value === 'word') {
    activePopover.value = 'none';
    return;
  }
  const instance = editor.value;
  if (instance) {
    const { from, to } = instance.state.selection;
    wordLabelDraft.value = from !== to ? instance.state.doc.textBetween(from, to, ' ') : '';
  } else {
    wordLabelDraft.value = '';
  }
  wordSenseDraft.value = '';
  activePopover.value = 'word';
  void nextTick(() => wordInputRef.value?.focus());
}

function insertWordRef(): void {
  const label = wordLabelDraft.value.trim();
  if (label.length === 0) {
    return;
  }
  const sense = wordSenseDraft.value.trim();
  editor.value
    ?.chain()
    .focus()
    .insertContent({
      type: 'wordRef',
      attrs: {
        label,
        sense: sense.length > 0 ? sense : null,
      },
    })
    .run();
  wordLabelDraft.value = '';
  wordSenseDraft.value = '';
  activePopover.value = 'none';
}

function createContentFromMarkdown(markdown: string) {
  const parsed = markdownToProseMirrorDoc(markdown);
  return proseMirrorJsonToTipTap(parsed.doc);
}

onMounted(() => {
  const instance = new Editor({
    content: createContentFromMarkdown(props.modelValue),
    editable: !props.disabled,
    autofocus: props.autofocus ? 'end' : false,
    extensions: createQrimNoteExtensions({ placeholder: props.placeholder }),
    editorProps: {
      attributes: {
        class:
          'qrim-note-prosemirror min-h-24 w-full px-3 py-2.5 text-base leading-relaxed text-zinc-900 focus:outline-none dark:text-zinc-100',
        'aria-label': 'Personal note editor',
      },
      handleKeyDown: (_view, event) => {
        if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
          event.preventDefault();
          handleSave();
          return true;
        }
        if (event.key === 'Escape') {
          event.preventDefault();
          handleCancel();
          return true;
        }
        return false;
      },
    },
    onUpdate: () => {
      const markdown = serializeCurrentEditor();
      lastSerializedMarkdown.value = markdown;
      emit('update:modelValue', markdown);
    },
  });
  editor.value = instance;
});

watch(
  () => props.modelValue,
  (nextValue) => {
    const instance = editor.value;
    if (!instance) {
      lastSerializedMarkdown.value = nextValue;
      return;
    }
    const normalizedNext = nextValue.replace(/\n$/, '');
    if (normalizedNext === lastSerializedMarkdown.value) {
      return;
    }
    lastSerializedMarkdown.value = normalizedNext;
    instance.commands.setContent(createContentFromMarkdown(nextValue), { emitUpdate: false });
  },
);

watch(
  () => props.disabled,
  (nextDisabled) => {
    editor.value?.setEditable(!nextDisabled);
  },
);

onBeforeUnmount(() => {
  editor.value?.destroy();
  editor.value = null;
});
</script>

<template>
  <div
    data-qrim-note-editor
    class="rounded-xl border border-zinc-300 bg-surface-card transition-colors focus-within:border-accent-primary dark:border-zinc-700"
  >
    <!-- Touch-first compact formatting toolbar (min-h-11 / 44px hit targets) -->
    <div
      role="toolbar"
      aria-label="Note formatting"
      class="flex flex-wrap items-center gap-1 border-b border-zinc-200/80 px-1.5 py-1 dark:border-zinc-800"
    >
      <button
        type="button"
        data-toolbar-bold
        aria-label="Bold"
        :aria-pressed="isBoldActive"
        :disabled="disabled"
        class="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg text-sm font-bold transition-colors focus-visible:outline-2 focus-visible:outline-accent-primary disabled:opacity-45"
        :class="
          isBoldActive
            ? 'bg-teal-100 text-teal-900 dark:bg-teal-950/60 dark:text-teal-200'
            : 'text-zinc-700 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800'
        "
        @mousedown.prevent
        @click="toggleBold"
      >
        B
      </button>

      <button
        type="button"
        data-toolbar-italic
        aria-label="Italic"
        :aria-pressed="isItalicActive"
        :disabled="disabled"
        class="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg text-sm italic font-medium transition-colors focus-visible:outline-2 focus-visible:outline-accent-primary disabled:opacity-45"
        :class="
          isItalicActive
            ? 'bg-teal-100 text-teal-900 dark:bg-teal-950/60 dark:text-teal-200'
            : 'text-zinc-700 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800'
        "
        @mousedown.prevent
        @click="toggleItalic"
      >
        I
      </button>

      <button
        type="button"
        data-toolbar-code
        aria-label="Inline code"
        :aria-pressed="isCodeActive"
        :disabled="disabled"
        class="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg font-mono text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-accent-primary disabled:opacity-45"
        :class="
          isCodeActive
            ? 'bg-teal-100 text-teal-900 dark:bg-teal-950/60 dark:text-teal-200'
            : 'text-zinc-700 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800'
        "
        @mousedown.prevent
        @click="toggleCode"
      >
        &lt;/&gt;
      </button>

      <button
        type="button"
        data-toolbar-bullet-list
        aria-label="Bullet list"
        :aria-pressed="isBulletListActive"
        :disabled="disabled"
        class="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg transition-colors focus-visible:outline-2 focus-visible:outline-accent-primary disabled:opacity-45"
        :class="
          isBulletListActive
            ? 'bg-teal-100 text-teal-900 dark:bg-teal-950/60 dark:text-teal-200'
            : 'text-zinc-700 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800'
        "
        @mousedown.prevent
        @click="toggleBulletList"
      >
        <svg
          aria-hidden="true"
          class="size-4"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
        >
          <line x1="8" y1="6" x2="21" y2="6" />
          <line x1="8" y1="12" x2="21" y2="12" />
          <line x1="8" y1="18" x2="21" y2="18" />
          <circle cx="4" cy="6" r="1" fill="currentColor" />
          <circle cx="4" cy="12" r="1" fill="currentColor" />
          <circle cx="4" cy="18" r="1" fill="currentColor" />
        </svg>
      </button>

      <button
        type="button"
        data-toolbar-link
        aria-label="Insert link"
        :aria-pressed="isLinkActive || activePopover === 'link'"
        :disabled="disabled"
        class="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg transition-colors focus-visible:outline-2 focus-visible:outline-accent-primary disabled:opacity-45"
        :class="
          isLinkActive || activePopover === 'link'
            ? 'bg-teal-100 text-teal-900 dark:bg-teal-950/60 dark:text-teal-200'
            : 'text-zinc-700 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800'
        "
        @mousedown.prevent
        @click="openLinkBar"
      >
        <svg
          aria-hidden="true"
          class="size-4"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
        >
          <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
          <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
        </svg>
      </button>

      <button
        type="button"
        data-toolbar-word
        aria-label="Insert word reference"
        :aria-pressed="activePopover === 'word'"
        :disabled="disabled"
        class="inline-flex min-h-11 items-center rounded-lg px-3 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-accent-primary disabled:opacity-45"
        :class="
          activePopover === 'word'
            ? 'bg-teal-100 text-teal-900 dark:bg-teal-950/60 dark:text-teal-200'
            : 'text-zinc-700 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800'
        "
        @mousedown.prevent
        @click="openWordBar"
      >
        Word
      </button>
    </div>

    <!-- Inline Link input bar (no native prompt dialogs) -->
    <form
      v-if="activePopover === 'link'"
      class="flex flex-col gap-2 border-b border-zinc-200/80 bg-surface-subtle p-2.5 sm:flex-row sm:items-center dark:border-zinc-800"
      @submit.prevent="applyLink"
    >
      <input
        ref="linkInputRef"
        v-model="linkUrlDraft"
        type="url"
        placeholder="https://example.com"
        aria-label="Link URL"
        class="min-h-11 flex-1 rounded-lg border border-zinc-300 bg-surface-card px-3 text-base text-zinc-900 focus:border-accent-primary focus:outline-none dark:border-zinc-700 dark:text-zinc-100"
      />
      <div class="flex items-center gap-1.5">
        <button
          v-if="isLinkActive"
          type="button"
          class="inline-flex min-h-11 items-center rounded-lg px-3 text-xs font-medium text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40"
          @click="removeLink"
        >
          Remove
        </button>
        <button
          type="button"
          class="inline-flex min-h-11 items-center rounded-lg px-3 text-xs font-medium text-zinc-600 hover:bg-zinc-200/60 dark:text-zinc-300 dark:hover:bg-zinc-800"
          @click="activePopover = 'none'"
        >
          Cancel
        </button>
        <button
          type="submit"
          class="inline-flex min-h-11 items-center rounded-lg bg-accent-primary px-3.5 text-xs font-semibold text-white hover:opacity-90 dark:text-zinc-950"
        >
          Apply
        </button>
      </div>
      <p v-if="linkError" class="text-xs text-rose-600 sm:basis-full dark:text-rose-400">
        {{ linkError }}
      </p>
    </form>

    <!-- Inline Word Reference insertion bar (hides raw directive syntax) -->
    <form
      v-if="activePopover === 'word'"
      class="flex flex-col gap-2 border-b border-zinc-200/80 bg-surface-subtle p-2.5 sm:flex-row sm:items-center dark:border-zinc-800"
      @submit.prevent="insertWordRef"
    >
      <input
        ref="wordInputRef"
        v-model="wordLabelDraft"
        type="text"
        placeholder="Word or phrase (e.g. manger)"
        aria-label="Word label"
        class="min-h-11 flex-1 rounded-lg border border-zinc-300 bg-surface-card px-3 text-base text-zinc-900 focus:border-accent-primary focus:outline-none dark:border-zinc-700 dark:text-zinc-100"
      />
      <input
        v-model="wordSenseDraft"
        type="text"
        placeholder="Lexicon key (optional)"
        aria-label="Lexicon sense key"
        class="min-h-11 sm:w-44 rounded-lg border border-zinc-300 bg-surface-card px-3 text-base text-zinc-900 focus:border-accent-primary focus:outline-none dark:border-zinc-700 dark:text-zinc-100"
      />
      <div class="flex items-center gap-1.5">
        <button
          type="button"
          class="inline-flex min-h-11 items-center rounded-lg px-3 text-xs font-medium text-zinc-600 hover:bg-zinc-200/60 dark:text-zinc-300 dark:hover:bg-zinc-800"
          @click="activePopover = 'none'"
        >
          Cancel
        </button>
        <button
          type="submit"
          class="inline-flex min-h-11 items-center rounded-lg bg-accent-primary px-3.5 text-xs font-semibold text-white hover:opacity-90 dark:text-zinc-950"
        >
          Insert
        </button>
      </div>
    </form>

    <!-- TipTap Editable Surface -->
    <EditorContent v-if="editor" :editor="editor" />
    <div
      v-else
      class="min-h-24 px-3 py-2.5 text-base leading-relaxed text-zinc-400 dark:text-zinc-500"
    >
      {{ placeholder }}
    </div>

    <!-- Footer Actions -->
    <div
      v-if="showActions"
      class="flex flex-wrap items-center justify-end gap-2 border-t border-zinc-200/70 px-2.5 py-2 dark:border-zinc-800"
    >
      <button
        type="button"
        data-editor-cancel
        class="inline-flex min-h-11 items-center rounded-lg border border-zinc-300 bg-surface-card px-3 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-accent-primary dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
        @click="handleCancel"
      >
        Cancel
      </button>
      <button
        type="button"
        data-editor-save
        :disabled="disabled"
        class="inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-accent-primary px-3.5 text-xs font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-45 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-primary dark:text-zinc-950"
        @click="handleSave"
      >
        <span>{{ saveLabel }}</span>
        <ShortcutKbd :keys="['Ctrl', 'Enter']" />
      </button>
    </div>
  </div>
</template>

<style scoped>
:deep(.qrim-note-prosemirror p) {
  margin: 0.25rem 0;
}

:deep(.qrim-note-prosemirror ul) {
  list-style-type: disc;
  padding-left: 1.5rem;
  margin: 0.375rem 0;
}

:deep(.qrim-note-prosemirror ol) {
  list-style-type: decimal;
  padding-left: 1.5rem;
  margin: 0.375rem 0;
}

:deep(.qrim-note-prosemirror code) {
  border-radius: 0.25rem;
  background-color: rgb(244 244 245);
  padding: 0.1rem 0.35rem;
  font-family: var(--font-mono);
  font-size: 0.875em;
}

:deep(.dark .qrim-note-prosemirror code) {
  background-color: rgb(39 39 42);
}

:deep(.qrim-note-prosemirror a) {
  color: var(--color-accent-primary);
  text-decoration: underline;
  text-underline-offset: 3px;
}

:deep(.qrim-note-prosemirror p.is-editor-empty:first-child::before) {
  color: rgb(161 161 170);
  content: attr(data-placeholder);
  float: left;
  height: 0;
  pointer-events: none;
}
</style>
