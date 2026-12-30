<script setup lang="ts">
import type { ProseMirrorMarkJson, ProseMirrorNodeJson } from '@qrim/markdown';
import {
  type TheoryRefPayload,
  type WordRefPayload,
  extractTheoryRefPayload,
  extractWordRefPayload,
  getStringAttr,
  sanitizeUrl,
} from '../types';
import TheoryRefPill from './TheoryRefPill.vue';
import WordRefChip from './WordRefChip.vue';

defineProps<{
  nodes: ReadonlyArray<ProseMirrorNodeJson>;
}>();

const emit = defineEmits<{
  selectWord: [payload: WordRefPayload];
  openTheory: [payload: TheoryRefPayload];
}>();

function findMark(
  marks: ReadonlyArray<ProseMirrorMarkJson> | undefined,
  type: string,
): ProseMirrorMarkJson | undefined {
  return marks?.find((mark) => mark.type === type);
}

function getSafeLinkHref(node: ProseMirrorNodeJson): string | null {
  const linkMark = findMark(node.marks, 'link');
  return sanitizeUrl(getStringAttr(linkMark?.attrs, 'href'));
}

function getLinkTitle(node: ProseMirrorNodeJson): string | undefined {
  const linkMark = findMark(node.marks, 'link');
  const title = getStringAttr(linkMark?.attrs, 'title');
  return title ?? undefined;
}

function hasMark(node: ProseMirrorNodeJson, type: string): boolean {
  return findMark(node.marks, type) !== undefined;
}

function getMarkClasses(node: ProseMirrorNodeJson, includeLinkStyle: boolean): string[] {
  const classes: string[] = [];
  if (includeLinkStyle) {
    classes.push(
      'text-accent-primary underline decoration-accent-primary/60 underline-offset-4 hover:decoration-accent-primary',
    );
  }
  if (hasMark(node, 'bold')) {
    classes.push('font-semibold');
  }
  if (hasMark(node, 'italic')) {
    classes.push('italic');
  }
  if (hasMark(node, 'strike')) {
    classes.push('line-through');
  }
  if (hasMark(node, 'code')) {
    classes.push(
      'rounded bg-zinc-100 px-1.5 py-0.5 font-mono text-[0.875em] text-zinc-900 dark:bg-zinc-800 dark:text-zinc-100',
    );
  }
  return classes;
}

function getTextSemanticTag(node: ProseMirrorNodeJson): 'code' | 'strong' | 'em' | 's' | 'span' {
  if (hasMark(node, 'code')) {
    return 'code';
  }
  if (hasMark(node, 'bold')) {
    return 'strong';
  }
  if (hasMark(node, 'italic')) {
    return 'em';
  }
  if (hasMark(node, 'strike')) {
    return 's';
  }
  return 'span';
}

function getImageSrc(node: ProseMirrorNodeJson): string | null {
  return sanitizeUrl(getStringAttr(node.attrs, 'src'));
}

function getImageAlt(node: ProseMirrorNodeJson): string {
  return getStringAttr(node.attrs, 'alt') ?? '';
}

function getImageTitle(node: ProseMirrorNodeJson): string | undefined {
  return getStringAttr(node.attrs, 'title') ?? undefined;
}

function getDirectiveLabel(node: ProseMirrorNodeJson): string {
  return getStringAttr(node.attrs, 'label') ?? '';
}
</script>

<template>
  <template v-for="(node, idx) in nodes" :key="`${node.type}-${idx}`">
    <template v-if="node.type === 'text'">
      <a
        v-if="getSafeLinkHref(node)"
        :href="getSafeLinkHref(node) ?? undefined"
        :title="getLinkTitle(node)"
        target="_blank"
        rel="noopener noreferrer nofollow"
        :class="getMarkClasses(node, true)"
        >{{ node.text ?? '' }}</a
      >
      <component
        :is="getTextSemanticTag(node)"
        v-else-if="node.marks && node.marks.length > 0"
        :class="getMarkClasses(node, false)"
        >{{ node.text ?? '' }}</component
      >
      <template v-else>{{ node.text ?? '' }}</template>
    </template>

    <br v-else-if="node.type === 'hardBreak'" />

    <img
      v-else-if="node.type === 'image' && getImageSrc(node)"
      :src="getImageSrc(node) ?? undefined"
      :alt="getImageAlt(node)"
      :title="getImageTitle(node)"
      loading="lazy"
      class="inline-block max-h-64 max-w-full rounded-lg border border-zinc-200/80 align-middle dark:border-zinc-800"
    />

    <WordRefChip
      v-else-if="node.type === 'wordRef'"
      :payload="extractWordRefPayload(node.attrs)"
      @select-word="emit('selectWord', $event)"
    />

    <TheoryRefPill
      v-else-if="node.type === 'theoryRef'"
      :payload="extractTheoryRefPayload(node.attrs)"
      @open-theory="emit('openTheory', $event)"
    />

    <span
      v-else-if="node.type === 'inlineDirective' && getDirectiveLabel(node)"
      class="inline-flex items-center rounded-md bg-zinc-100 px-1.5 py-0.5 text-sm font-medium text-zinc-700 dark:bg-zinc-800 dark:text-zinc-200"
    >
      {{ getDirectiveLabel(node) }}
    </span>
  </template>
</template>
