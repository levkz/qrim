<script setup lang="ts">
import type { ProseMirrorNodeJson } from '@qrim/markdown';
import { computed, nextTick, watch } from 'vue';
import AudioBlockPlayer from './blocks/AudioBlockPlayer.vue';
import ExerciseBlockSlot from './blocks/ExerciseBlockSlot.vue';
import QrimInlineNodes from './blocks/QrimInlineNodes.vue';
import {
  type ExerciseAttemptPayload,
  type TheoryRefPayload,
  type WordRefPayload,
  getBlockId,
  getBooleanAttr,
  getNumberAttr,
  getStringAttr,
  getTableAlignments,
  humanizeDirectiveLabel,
} from './types';

const props = withDefaults(
  defineProps<{
    doc: ProseMirrorNodeJson;
    highlightedBlockId?: string | null;
    languageCode?: string;
    showGutterActions?: boolean;
    compact?: boolean;
    bookmarkedBlockIds?: ReadonlyArray<string>;
  }>(),
  {
    highlightedBlockId: null,
    languageCode: 'fr',
    showGutterActions: true,
    compact: false,
    bookmarkedBlockIds: () => [],
  },
);

const emit = defineEmits<{
  selectWord: [payload: WordRefPayload];
  openTheory: [payload: TheoryRefPayload];
  bookmarkBlock: [blockId: string];
  addNote: [blockId: string];
  exerciseAttempt: [payload: ExerciseAttemptPayload];
}>();

const blocks = computed<ReadonlyArray<ProseMirrorNodeJson>>(() => props.doc.content ?? []);
const bookmarkedSet = computed(() => new Set(props.bookmarkedBlockIds));

watch(
  () => props.highlightedBlockId,
  async (nextId) => {
    if (!nextId || typeof document === 'undefined') {
      return;
    }
    await nextTick();
    const target = document.getElementById(nextId);
    target?.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
  },
  { immediate: true },
);

function headingTag(node: ProseMirrorNodeJson): 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6' {
  const level = getNumberAttr(node.attrs, 'level');
  switch (level) {
    case 1:
      return 'h1';
    case 2:
      return 'h2';
    case 3:
      return 'h3';
    case 4:
      return 'h4';
    case 5:
      return 'h5';
    case 6:
      return 'h6';
    default:
      return 'h2';
  }
}

function headingClasses(node: ProseMirrorNodeJson): string {
  const level = getNumberAttr(node.attrs, 'level') ?? 2;
  switch (level) {
    case 1:
      return 'text-2xl font-semibold tracking-tight text-zinc-950 sm:text-3xl dark:text-zinc-50';
    case 2:
      return 'mt-2 text-xl font-semibold tracking-tight text-zinc-900 sm:text-2xl dark:text-zinc-100';
    case 3:
      return 'text-lg font-semibold text-zinc-900 dark:text-zinc-100';
    default:
      return 'text-base font-semibold text-zinc-900 dark:text-zinc-100';
  }
}

function listStart(node: ProseMirrorNodeJson): number | undefined {
  const start = getNumberAttr(node.attrs, 'start');
  return start !== null && start !== 1 ? start : undefined;
}

function codeBlockText(node: ProseMirrorNodeJson): string {
  return (node.content ?? []).map((child) => child.text ?? '').join('');
}

function tableCellAlignClass(tableNode: ProseMirrorNodeJson, colIndex: number): string {
  const aligns = getTableAlignments(tableNode.attrs);
  const align = aligns[colIndex];
  if (align === 'right') {
    return 'text-right';
  }
  if (align === 'center') {
    return 'text-center';
  }
  return 'text-left';
}

function getDirectiveHeading(node: ProseMirrorNodeJson): string {
  return humanizeDirectiveLabel(getStringAttr(node.attrs, 'name') ?? 'note');
}

function getContainerBodyLines(node: ProseMirrorNodeJson): ReadonlyArray<string> {
  const raw = getStringAttr(node.attrs, 'rawBody');
  if (!raw) {
    return [];
  }
  return raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.startsWith(':::'));
}

function isHighlighted(blockId: string | null): boolean {
  return blockId !== null && props.highlightedBlockId === blockId;
}

function isBookmarked(blockId: string | null): boolean {
  return blockId !== null && bookmarkedSet.value.has(blockId);
}
</script>

<template>
  <article
    data-qrim-document-renderer
    class="mx-auto w-full max-w-2xl font-reading text-zinc-800 dark:text-zinc-200"
    :class="compact ? 'space-y-4 text-base leading-relaxed' : 'space-y-5 text-[1.125rem] leading-relaxed'"
  >
    <div
      v-for="(block, blockIdx) in blocks"
      :id="getBlockId(block.attrs) ?? undefined"
      :key="`${getBlockId(block.attrs) ?? block.type}-${blockIdx}`"
      :data-block-id="getBlockId(block.attrs) ?? undefined"
      :data-highlighted="isHighlighted(getBlockId(block.attrs)) ? 'true' : undefined"
      class="group/block rounded-xl transition-colors"
      :class="[
        isHighlighted(getBlockId(block.attrs))
          ? 'bg-teal-50/75 px-3 py-2 ring-2 ring-accent-primary/45 dark:bg-teal-950/35'
          : '',
      ]"
    >
      <div class="flex items-start gap-2">
        <div class="min-w-0 flex-1">
          <!-- Headings -->
          <component
            :is="headingTag(block)"
            v-if="block.type === 'heading'"
            :class="headingClasses(block)"
          >
            <QrimInlineNodes
              :nodes="block.content ?? []"
              @select-word="emit('selectWord', $event)"
              @open-theory="emit('openTheory', $event)"
            />
          </component>

          <!-- Paragraph -->
          <p v-else-if="block.type === 'paragraph'" class="leading-relaxed">
            <QrimInlineNodes
              :nodes="block.content ?? []"
              @select-word="emit('selectWord', $event)"
              @open-theory="emit('openTheory', $event)"
            />
          </p>

          <!-- Blockquote -->
          <blockquote
            v-else-if="block.type === 'blockquote'"
            class="space-y-2 rounded-r-xl border-l-4 border-accent-primary/45 bg-surface-subtle/80 px-4 py-3 text-zinc-700 dark:text-zinc-300"
          >
            <template v-for="(child, childIdx) in block.content ?? []" :key="`bq-${childIdx}`">
              <p
                v-if="child.type === 'paragraph'"
                :id="
                  getBlockId(child.attrs) && getBlockId(child.attrs) !== getBlockId(block.attrs)
                    ? (getBlockId(child.attrs) ?? undefined)
                    : undefined
                "
                class="leading-relaxed"
              >
                <QrimInlineNodes
                  :nodes="child.content ?? []"
                  @select-word="emit('selectWord', $event)"
                  @open-theory="emit('openTheory', $event)"
                />
              </p>
            </template>
          </blockquote>

          <!-- Bullet List -->
          <ul
            v-else-if="block.type === 'bulletList'"
            class="list-disc space-y-1.5 pl-6 marker:text-zinc-400"
          >
            <li
              v-for="(item, itemIdx) in block.content ?? []"
              :id="getBlockId(item.attrs) ?? undefined"
              :key="`ul-item-${itemIdx}`"
              :data-block-id="getBlockId(item.attrs) ?? undefined"
              class="space-y-1.5"
              :class="getBooleanAttr(item.attrs, 'checked') !== null ? 'list-none -ml-6 flex items-start gap-2' : ''"
            >
              <input
                v-if="getBooleanAttr(item.attrs, 'checked') !== null"
                type="checkbox"
                disabled
                :checked="getBooleanAttr(item.attrs, 'checked') === true"
                class="mt-1.5 size-4 shrink-0 accent-accent-primary"
              />
              <div class="min-w-0 flex-1 space-y-1.5">
                <template v-for="(child, childIdx) in item.content ?? []" :key="`li-c-${childIdx}`">
                  <p v-if="child.type === 'paragraph'" class="leading-relaxed">
                    <QrimInlineNodes
                      :nodes="child.content ?? []"
                      @select-word="emit('selectWord', $event)"
                      @open-theory="emit('openTheory', $event)"
                    />
                  </p>
                  <ul
                    v-else-if="child.type === 'bulletList'"
                    class="list-disc space-y-1 pl-6 marker:text-zinc-400"
                  >
                    <li
                      v-for="(sub, subIdx) in child.content ?? []"
                      :id="getBlockId(sub.attrs) ?? undefined"
                      :key="`sub-ul-${subIdx}`"
                    >
                      <template v-for="(sc, scIdx) in sub.content ?? []" :key="`sc-${scIdx}`">
                        <p v-if="sc.type === 'paragraph'" class="leading-relaxed">
                          <QrimInlineNodes
                            :nodes="sc.content ?? []"
                            @select-word="emit('selectWord', $event)"
                            @open-theory="emit('openTheory', $event)"
                          />
                        </p>
                      </template>
                    </li>
                  </ul>
                  <ol
                    v-else-if="child.type === 'orderedList'"
                    :start="listStart(child)"
                    class="list-decimal space-y-1 pl-6 marker:text-zinc-500"
                  >
                    <li
                      v-for="(sub, subIdx) in child.content ?? []"
                      :id="getBlockId(sub.attrs) ?? undefined"
                      :key="`sub-ol-${subIdx}`"
                    >
                      <template v-for="(sc, scIdx) in sub.content ?? []" :key="`sco-${scIdx}`">
                        <p v-if="sc.type === 'paragraph'" class="leading-relaxed">
                          <QrimInlineNodes
                            :nodes="sc.content ?? []"
                            @select-word="emit('selectWord', $event)"
                            @open-theory="emit('openTheory', $event)"
                          />
                        </p>
                      </template>
                    </li>
                  </ol>
                </template>
              </div>
            </li>
          </ul>

          <!-- Ordered List -->
          <ol
            v-else-if="block.type === 'orderedList'"
            :start="listStart(block)"
            class="list-decimal space-y-1.5 pl-6 marker:text-zinc-500"
          >
            <li
              v-for="(item, itemIdx) in block.content ?? []"
              :id="getBlockId(item.attrs) ?? undefined"
              :key="`ol-item-${itemIdx}`"
              :data-block-id="getBlockId(item.attrs) ?? undefined"
              class="space-y-1.5"
            >
              <template v-for="(child, childIdx) in item.content ?? []" :key="`oli-c-${childIdx}`">
                <p v-if="child.type === 'paragraph'" class="leading-relaxed">
                  <QrimInlineNodes
                    :nodes="child.content ?? []"
                    @select-word="emit('selectWord', $event)"
                    @open-theory="emit('openTheory', $event)"
                  />
                </p>
              </template>
            </li>
          </ol>

          <!-- Code Block -->
          <pre
            v-else-if="block.type === 'codeBlock'"
            class="overflow-x-auto rounded-xl border border-zinc-200/80 bg-zinc-900 p-4 font-mono text-sm leading-relaxed text-zinc-100 dark:border-zinc-800"
          ><code>{{ codeBlockText(block) }}</code></pre>

          <!-- Horizontal Rule -->
          <hr
            v-else-if="block.type === 'horizontalRule'"
            class="my-2 border-zinc-200 dark:border-zinc-800"
          />

          <!-- GFM Table -->
          <div
            v-else-if="block.type === 'table'"
            class="overflow-x-auto rounded-xl border border-zinc-200/80 bg-surface-card dark:border-zinc-800"
          >
            <table class="min-w-full border-collapse text-sm">
              <tbody>
                <tr
                  v-for="(row, rowIdx) in block.content ?? []"
                  :key="`row-${rowIdx}`"
                  class="border-b border-zinc-200/70 last:border-b-0 dark:border-zinc-800/80"
                >
                  <component
                    :is="cell.type === 'tableHeader' ? 'th' : 'td'"
                    v-for="(cell, colIdx) in row.content ?? []"
                    :key="`cell-${rowIdx}-${colIdx}`"
                    class="px-3.5 py-2.5 align-top"
                    :class="[
                      tableCellAlignClass(block, colIdx),
                      cell.type === 'tableHeader'
                        ? 'bg-surface-subtle text-xs font-semibold uppercase tracking-wide text-zinc-600 dark:text-zinc-300'
                        : 'text-zinc-800 dark:text-zinc-200',
                    ]"
                  >
                    <template v-for="(cellChild, ccIdx) in cell.content ?? []" :key="`cc-${ccIdx}`">
                      <QrimInlineNodes
                        v-if="cellChild.type === 'paragraph'"
                        :nodes="cellChild.content ?? []"
                        @select-word="emit('selectWord', $event)"
                        @open-theory="emit('openTheory', $event)"
                      />
                    </template>
                  </component>
                </tr>
              </tbody>
            </table>
          </div>

          <!-- Audio Block -->
          <AudioBlockPlayer
            v-else-if="block.type === 'audioBlock'"
            :attrs="block.attrs"
          />

          <!-- Inline Exercise Block -->
          <ExerciseBlockSlot
            v-else-if="block.type === 'exerciseBlock'"
            :attrs="block.attrs"
            :block-id="getBlockId(block.attrs) ?? undefined"
            :language-code="languageCode"
            @open-theory="emit('openTheory', $event)"
            @attempt="emit('exerciseAttempt', $event)"
          />

          <!-- Generic Leaf Directive -->
          <div
            v-else-if="block.type === 'leafDirective'"
            class="rounded-xl border border-zinc-200/80 bg-surface-subtle px-3.5 py-2.5 text-sm text-zinc-700 dark:border-zinc-800 dark:text-zinc-300"
          >
            {{ getStringAttr(block.attrs, 'label') || getDirectiveHeading(block) }}
          </div>

          <!-- Generic Container Directive (callout) -->
          <aside
            v-else-if="block.type === 'containerDirective'"
            class="space-y-1.5 rounded-xl border border-teal-700/20 bg-teal-50/40 p-4 text-sm text-zinc-800 dark:border-teal-400/20 dark:bg-teal-950/20 dark:text-zinc-200"
          >
            <p class="text-xs font-semibold uppercase tracking-wide text-teal-800 dark:text-teal-300">
              {{ getDirectiveHeading(block) }}
            </p>
            <p
              v-for="(line, lineIdx) in getContainerBodyLines(block)"
              :key="`dir-line-${lineIdx}`"
              class="leading-relaxed"
            >
              {{ line }}
            </p>
          </aside>
        </div>

        <!-- Touch-first block gutter actions (ADR-0013 & ADR-0014) -->
        <div
          v-if="showGutterActions && getBlockId(block.attrs)"
          class="flex shrink-0 items-center gap-0.5 opacity-70 transition-opacity hover:opacity-100 focus-within:opacity-100 sm:opacity-55 sm:group-hover/block:opacity-100"
        >
          <button
            type="button"
            data-gutter-bookmark
            :aria-label="isBookmarked(getBlockId(block.attrs)) ? 'Remove bookmark' : 'Bookmark section'"
            :aria-pressed="isBookmarked(getBlockId(block.attrs))"
            class="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg transition-colors hover:bg-zinc-200/70 focus-visible:outline-2 focus-visible:outline-accent-primary dark:hover:bg-zinc-800"
            :class="
              isBookmarked(getBlockId(block.attrs))
                ? 'text-accent-primary'
                : 'text-zinc-500 dark:text-zinc-400'
            "
            @click="emit('bookmarkBlock', getBlockId(block.attrs) ?? '')"
          >
            <svg
              aria-hidden="true"
              class="size-4"
              viewBox="0 0 24 24"
              :fill="isBookmarked(getBlockId(block.attrs)) ? 'currentColor' : 'none'"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
            >
              <path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z" />
            </svg>
          </button>

          <button
            type="button"
            data-gutter-note
            aria-label="Add personal note"
            class="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg text-zinc-500 transition-colors hover:bg-amber-100/70 hover:text-amber-900 focus-visible:outline-2 focus-visible:outline-accent-primary dark:text-zinc-400 dark:hover:bg-amber-950/50 dark:hover:text-amber-200"
            @click="emit('addNote', getBlockId(block.attrs) ?? '')"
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
              <path d="M12 20h9" />
              <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" />
            </svg>
          </button>
        </div>
      </div>

      <!-- Optional SideNoteCard slot anchored beside/below canonical block (ADR-0014) -->
      <div v-if="getBlockId(block.attrs)" class="mt-2">
        <slot name="after-block" :block-id="getBlockId(block.attrs) ?? ''" />
      </div>
    </div>
  </article>
</template>
