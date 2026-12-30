import type {
  ProseMirrorAttrValue,
  ProseMirrorMarkJson,
  ProseMirrorNodeJson,
} from '@qrim/markdown';
import {
  type AnyExtension,
  Extension,
  type JSONContent,
  Node,
  mergeAttributes,
} from '@tiptap/core';
import { Image } from '@tiptap/extension-image';
import { Link } from '@tiptap/extension-link';
import { Placeholder } from '@tiptap/extension-placeholder';
import { Table, TableCell, TableHeader, TableRow } from '@tiptap/extension-table';
import { StarterKit } from '@tiptap/starter-kit';
import { sanitizeUrl } from './types';

const BLOCK_ID_NODE_TYPES = [
  'heading',
  'paragraph',
  'blockquote',
  'bulletList',
  'orderedList',
  'listItem',
  'codeBlock',
  'table',
] as const;

/**
 * Global TipTap extension preserving `@qrim/markdown` `{#block-id}` attributes
 * on standard block nodes so round-trips never lose explicit anchors.
 */
export const BlockIdAttribute = Extension.create({
  name: 'blockIdAttribute',

  addGlobalAttributes() {
    return [
      {
        types: [...BLOCK_ID_NODE_TYPES],
        attributes: {
          blockId: {
            default: null,
            parseHTML: (element: HTMLElement) =>
              element.getAttribute('data-block-id') ?? element.getAttribute('id') ?? null,
            renderHTML: (attributes: Record<string, unknown>) => {
              const blockId = attributes.blockId;
              if (typeof blockId !== 'string' || blockId.length === 0) {
                return {};
              }
              return {
                id: blockId,
                'data-block-id': blockId,
              };
            },
          },
        },
      },
      {
        types: ['listItem'],
        attributes: {
          checked: {
            default: null,
            parseHTML: (element: HTMLElement) => {
              const raw = element.getAttribute('data-checked');
              if (raw === 'true') {
                return true;
              }
              if (raw === 'false') {
                return false;
              }
              return null;
            },
            renderHTML: (attributes: Record<string, unknown>) => {
              const checked = attributes.checked;
              if (typeof checked !== 'boolean') {
                return {};
              }
              return {
                'data-checked': checked ? 'true' : 'false',
              };
            },
          },
        },
      },
    ];
  },
});

/** Inline atom node matching `@qrim/markdown` `wordRef` (`:word[label]{sense="..."}`). */
export const WordRefNode = Node.create({
  name: 'wordRef',
  group: 'inline',
  inline: true,
  atom: true,
  selectable: true,

  addAttributes() {
    return {
      label: { default: '' },
      sense: { default: null },
      extra: { default: null },
    };
  },

  parseHTML() {
    return [
      {
        tag: 'span[data-qrim-node="word-ref"]',
        getAttrs: (node) => {
          if (!(node instanceof HTMLElement)) {
            return false;
          }
          return {
            label: node.getAttribute('data-label') ?? node.textContent ?? '',
            sense: node.getAttribute('data-sense') ?? null,
          };
        },
      },
    ];
  },

  renderHTML({ HTMLAttributes }) {
    const label = typeof HTMLAttributes.label === 'string' ? HTMLAttributes.label : '';
    const sense = typeof HTMLAttributes.sense === 'string' ? HTMLAttributes.sense : undefined;
    return [
      'span',
      mergeAttributes({
        'data-qrim-node': 'word-ref',
        'data-label': label,
        ...(sense !== undefined ? { 'data-sense': sense } : {}),
        class:
          'inline-flex items-center rounded-md bg-teal-50/80 px-1.5 py-0.5 text-sm font-medium text-teal-900 underline decoration-dotted decoration-teal-700/60 underline-offset-4 dark:bg-teal-950/50 dark:text-teal-200 dark:decoration-teal-400/60',
      }),
      label,
    ];
  },
});

/** Inline atom node matching `@qrim/markdown` `theoryRef` (`:theory[label]{ref="..."}`). */
export const TheoryRefNode = Node.create({
  name: 'theoryRef',
  group: 'inline',
  inline: true,
  atom: true,
  selectable: true,

  addAttributes() {
    return {
      label: { default: '' },
      ref: { default: null },
      extra: { default: null },
    };
  },

  parseHTML() {
    return [
      {
        tag: 'span[data-qrim-node="theory-ref"]',
        getAttrs: (node) => {
          if (!(node instanceof HTMLElement)) {
            return false;
          }
          return {
            label: node.getAttribute('data-label') ?? node.textContent ?? '',
            ref: node.getAttribute('data-ref') ?? null,
          };
        },
      },
    ];
  },

  renderHTML({ HTMLAttributes }) {
    const label = typeof HTMLAttributes.label === 'string' ? HTMLAttributes.label : '';
    const ref = typeof HTMLAttributes.ref === 'string' ? HTMLAttributes.ref : undefined;
    return [
      'span',
      mergeAttributes({
        'data-qrim-node': 'theory-ref',
        'data-label': label,
        ...(ref !== undefined ? { 'data-ref': ref } : {}),
        class:
          'inline-flex items-center rounded-full border border-teal-700/30 bg-teal-50 px-2 py-0.5 text-xs font-medium text-teal-800 dark:border-teal-400/30 dark:bg-teal-950/40 dark:text-teal-200',
      }),
      label,
    ];
  },
});

/** Generic inline directive node matching `@qrim/markdown` `inlineDirective`. */
export const InlineDirectiveNode = Node.create({
  name: 'inlineDirective',
  group: 'inline',
  inline: true,
  atom: true,
  selectable: true,

  addAttributes() {
    return {
      name: { default: '' },
      label: { default: '' },
      attributes: { default: {} },
    };
  },

  parseHTML() {
    return [{ tag: 'span[data-qrim-node="inline-directive"]' }];
  },

  renderHTML({ HTMLAttributes }) {
    const label = typeof HTMLAttributes.label === 'string' ? HTMLAttributes.label : '';
    const name = typeof HTMLAttributes.name === 'string' ? HTMLAttributes.name : '';
    return [
      'span',
      mergeAttributes({
        'data-qrim-node': 'inline-directive',
        'data-name': name,
        class:
          'inline-flex items-center rounded bg-zinc-100 px-1.5 py-0.5 text-xs font-medium text-zinc-700 dark:bg-zinc-800 dark:text-zinc-200',
      }),
      label,
    ];
  },
});

/** Block atom node matching `@qrim/markdown` `audioBlock` (`::audio{...}`). */
export const AudioBlockNode = Node.create({
  name: 'audioBlock',
  group: 'block',
  atom: true,
  selectable: true,

  addAttributes() {
    return {
      blockId: { default: null },
      src: { default: '' },
      transcript: { default: null },
      extra: { default: null },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-qrim-node="audio-block"]' }];
  },

  renderHTML({ HTMLAttributes }) {
    const blockId = typeof HTMLAttributes.blockId === 'string' ? HTMLAttributes.blockId : undefined;
    return [
      'div',
      mergeAttributes({
        'data-qrim-node': 'audio-block',
        ...(blockId !== undefined ? { id: blockId, 'data-block-id': blockId } : {}),
        class:
          'rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300',
      }),
      'Audio clip',
    ];
  },
});

/** Generic leaf directive node matching `@qrim/markdown` `leafDirective`. */
export const LeafDirectiveNode = Node.create({
  name: 'leafDirective',
  group: 'block',
  atom: true,
  selectable: true,

  addAttributes() {
    return {
      blockId: { default: null },
      name: { default: '' },
      label: { default: '' },
      attributes: { default: {} },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-qrim-node="leaf-directive"]' }];
  },

  renderHTML({ HTMLAttributes }) {
    const label = typeof HTMLAttributes.label === 'string' ? HTMLAttributes.label : '';
    const blockId = typeof HTMLAttributes.blockId === 'string' ? HTMLAttributes.blockId : undefined;
    return [
      'div',
      mergeAttributes({
        'data-qrim-node': 'leaf-directive',
        ...(blockId !== undefined ? { id: blockId, 'data-block-id': blockId } : {}),
      }),
      label,
    ];
  },
});

/** Block atom node matching `@qrim/markdown` `exerciseBlock` (`:::exercise{...}`). */
export const ExerciseBlockNode = Node.create({
  name: 'exerciseBlock',
  group: 'block',
  atom: true,
  selectable: true,

  addAttributes() {
    return {
      blockId: { default: null },
      valid: { default: false },
      spec: { default: null },
      rawBody: { default: '' },
      attributes: { default: {} },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-qrim-node="exercise-block"]' }];
  },

  renderHTML({ HTMLAttributes }) {
    const blockId = typeof HTMLAttributes.blockId === 'string' ? HTMLAttributes.blockId : undefined;
    return [
      'div',
      mergeAttributes({
        'data-qrim-node': 'exercise-block',
        ...(blockId !== undefined ? { id: blockId, 'data-block-id': blockId } : {}),
        class:
          'rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300',
      }),
      'Embedded exercise',
    ];
  },
});

/** Generic container directive node matching `@qrim/markdown` `containerDirective`. */
export const ContainerDirectiveNode = Node.create({
  name: 'containerDirective',
  group: 'block',
  atom: true,
  selectable: true,

  addAttributes() {
    return {
      blockId: { default: null },
      name: { default: '' },
      rawBody: { default: '' },
      attributes: { default: {} },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-qrim-node="container-directive"]' }];
  },

  renderHTML({ HTMLAttributes }) {
    const name = typeof HTMLAttributes.name === 'string' ? HTMLAttributes.name : 'Note';
    const blockId = typeof HTMLAttributes.blockId === 'string' ? HTMLAttributes.blockId : undefined;
    return [
      'div',
      mergeAttributes({
        'data-qrim-node': 'container-directive',
        ...(blockId !== undefined ? { id: blockId, 'data-block-id': blockId } : {}),
      }),
      name,
    ];
  },
});

const QrimTable = Table.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      align: {
        default: null,
      },
    };
  },
});

const QrimLink = Link.configure({
  openOnClick: false,
  autolink: true,
  linkOnPaste: true,
  isAllowedUri: (url: string) => sanitizeUrl(url) !== null,
  HTMLAttributes: {
    rel: 'noopener noreferrer nofollow',
    target: '_blank',
  },
});

/**
 * Full MIT TipTap extension set matching `@qrim/markdown`'s pure ProseMirror JSON schema
 * (`doc`, CommonMark/GFM blocks & tables, marks, `{#block-id}`, `:word`, `:theory`,
 * `::audio`, `:::exercise`, and generic directives). Zero `@tiptap-pro/*` packages.
 */
export function createQrimDocumentExtensions(): AnyExtension[] {
  return [
    StarterKit.configure({
      link: false,
      underline: false,
      trailingNode: false,
      heading: { levels: [1, 2, 3, 4, 5, 6] },
    }),
    QrimLink,
    Image.configure({ inline: true }),
    QrimTable.configure({ resizable: false }),
    TableRow,
    TableHeader,
    TableCell,
    BlockIdAttribute,
    WordRefNode,
    TheoryRefNode,
    InlineDirectiveNode,
    AudioBlockNode,
    LeafDirectiveNode,
    ExerciseBlockNode,
    ContainerDirectiveNode,
  ];
}

/**
 * Lightweight MIT TipTap extension set for `QrimNoteEditor.vue`.
 * Uses the full `@qrim/markdown`-compatible schema so notes containing any supported
 * syntax round-trip losslessly, plus TipTap's MIT `Placeholder` extension.
 */
export function createQrimNoteExtensions(options?: { placeholder?: string }): AnyExtension[] {
  const extensions = createQrimDocumentExtensions();
  if (options?.placeholder !== undefined) {
    extensions.push(
      Placeholder.configure({
        placeholder: options.placeholder,
      }),
    );
  }
  return extensions;
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function toAttrValue(value: unknown): ProseMirrorAttrValue {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') {
    return value;
  }
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : null;
  }
  if (Array.isArray(value)) {
    return value.map((item) => toAttrValue(item));
  }
  if (isPlainRecord(value)) {
    const out: Record<string, ProseMirrorAttrValue> = {};
    for (const [key, val] of Object.entries(value)) {
      if (val !== undefined) {
        out[key] = toAttrValue(val);
      }
    }
    return out;
  }
  return String(value);
}

function normalizeNodeAttrsToTipTap(
  nodeType: string,
  attrs: Readonly<Record<string, ProseMirrorAttrValue>> | undefined,
): Record<string, unknown> | undefined {
  if (!attrs) {
    return undefined;
  }

  if (nodeType === 'wordRef') {
    const { label, sense, ...rest } = attrs;
    const hasExtra = Object.keys(rest).length > 0;
    return {
      label: typeof label === 'string' ? label : '',
      sense: typeof sense === 'string' ? sense : null,
      extra: hasExtra ? { ...rest } : null,
    };
  }

  if (nodeType === 'theoryRef') {
    const { label, ref, ...rest } = attrs;
    const hasExtra = Object.keys(rest).length > 0;
    return {
      label: typeof label === 'string' ? label : '',
      ref: typeof ref === 'string' ? ref : null,
      extra: hasExtra ? { ...rest } : null,
    };
  }

  if (nodeType === 'audioBlock') {
    const { blockId, src, transcript, ...rest } = attrs;
    const hasExtra = Object.keys(rest).length > 0;
    return {
      blockId: typeof blockId === 'string' ? blockId : null,
      src: typeof src === 'string' ? src : '',
      transcript: typeof transcript === 'string' ? transcript : null,
      extra: hasExtra ? { ...rest } : null,
    };
  }

  return { ...attrs };
}

function normalizeNodeToTipTap(node: ProseMirrorNodeJson): JSONContent {
  const attrs = normalizeNodeAttrsToTipTap(node.type, node.attrs);
  const marks = node.marks?.map((mark) => ({
    type: mark.type,
    ...(mark.attrs !== undefined ? { attrs: { ...mark.attrs } } : {}),
  }));
  const content = node.content?.map((child) => normalizeNodeToTipTap(child));

  return {
    type: node.type,
    ...(attrs !== undefined ? { attrs } : {}),
    ...(node.text !== undefined ? { text: node.text } : {}),
    ...(marks !== undefined && marks.length > 0 ? { marks } : {}),
    ...(content !== undefined && content.length > 0 ? { content } : {}),
  };
}

/**
 * Converts a pure `@qrim/markdown` `ProseMirrorNodeJson` document into TipTap `JSONContent`,
 * preserving arbitrary string directive attributes inside `extra` so TipTap's schema never drops them.
 */
export function proseMirrorJsonToTipTap(doc: ProseMirrorNodeJson): JSONContent {
  if (!doc.content || doc.content.length === 0) {
    return {
      type: 'doc',
      content: [{ type: 'paragraph' }],
    };
  }
  return normalizeNodeToTipTap(doc);
}

function normalizeMarkFromTipTap(mark: {
  type: string;
  attrs?: Record<string, unknown>;
}): ProseMirrorMarkJson {
  if (mark.type === 'link') {
    const rawHref = mark.attrs?.href;
    const rawTitle = mark.attrs?.title;
    const href = typeof rawHref === 'string' ? rawHref : '';
    const title = typeof rawTitle === 'string' && rawTitle.length > 0 ? rawTitle : undefined;
    return {
      type: 'link',
      attrs: {
        href,
        ...(title !== undefined ? { title } : {}),
      },
    };
  }
  if (!mark.attrs) {
    return { type: mark.type };
  }
  const cleanAttrs: Record<string, ProseMirrorAttrValue> = {};
  for (const [key, val] of Object.entries(mark.attrs)) {
    if (val !== undefined && val !== null) {
      cleanAttrs[key] = toAttrValue(val);
    }
  }
  return Object.keys(cleanAttrs).length > 0
    ? { type: mark.type, attrs: cleanAttrs }
    : { type: mark.type };
}

function normalizeNodeAttrsFromTipTap(
  nodeType: string,
  attrs: Record<string, unknown> | undefined,
): Record<string, ProseMirrorAttrValue> | undefined {
  if (!attrs) {
    return undefined;
  }

  if (nodeType === 'wordRef') {
    const out: Record<string, ProseMirrorAttrValue> = {
      label: typeof attrs.label === 'string' ? attrs.label : '',
      sense: typeof attrs.sense === 'string' && attrs.sense.length > 0 ? attrs.sense : null,
    };
    if (isPlainRecord(attrs.extra)) {
      for (const [key, val] of Object.entries(attrs.extra)) {
        if (val !== undefined) {
          out[key] = toAttrValue(val);
        }
      }
    }
    return out;
  }

  if (nodeType === 'theoryRef') {
    const out: Record<string, ProseMirrorAttrValue> = {
      label: typeof attrs.label === 'string' ? attrs.label : '',
      ref: typeof attrs.ref === 'string' && attrs.ref.length > 0 ? attrs.ref : null,
    };
    if (isPlainRecord(attrs.extra)) {
      for (const [key, val] of Object.entries(attrs.extra)) {
        if (val !== undefined) {
          out[key] = toAttrValue(val);
        }
      }
    }
    return out;
  }

  if (nodeType === 'audioBlock') {
    const out: Record<string, ProseMirrorAttrValue> = {
      src: typeof attrs.src === 'string' ? attrs.src : '',
    };
    if (typeof attrs.blockId === 'string' && attrs.blockId.length > 0) {
      out.blockId = attrs.blockId;
    }
    if (typeof attrs.transcript === 'string' && attrs.transcript.length > 0) {
      out.transcript = attrs.transcript;
    }
    if (isPlainRecord(attrs.extra)) {
      for (const [key, val] of Object.entries(attrs.extra)) {
        if (val !== undefined) {
          out[key] = toAttrValue(val);
        }
      }
    }
    return out;
  }

  const out: Record<string, ProseMirrorAttrValue> = {};
  for (const [key, val] of Object.entries(attrs)) {
    if (val === undefined) {
      continue;
    }
    if (key === 'blockId' && (val === null || val === '')) {
      continue;
    }
    if (key === 'checked' && val === null) {
      continue;
    }
    if (key === 'title' && (val === null || val === '')) {
      continue;
    }
    if (key === 'alt' && val === null) {
      continue;
    }
    if (key === 'align' && val === null) {
      continue;
    }
    if (key === 'start' && (nodeType !== 'orderedList' || val === null)) {
      continue;
    }
    if (key === 'language' && nodeType === 'codeBlock') {
      out.language = typeof val === 'string' ? val : null;
      continue;
    }
    if (key === 'spec' && nodeType === 'exerciseBlock') {
      out.spec = val === null ? null : toAttrValue(val);
      continue;
    }
    if (val !== null) {
      out[key] = toAttrValue(val);
    }
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

function normalizeNodeFromTipTap(node: JSONContent): ProseMirrorNodeJson {
  const type = typeof node.type === 'string' ? node.type : 'paragraph';
  const attrs = normalizeNodeAttrsFromTipTap(type, node.attrs);
  const marks = node.marks?.map((mark) => normalizeMarkFromTipTap(mark));
  const content = node.content?.map((child) => normalizeNodeFromTipTap(child));

  return {
    type,
    ...(attrs !== undefined ? { attrs } : {}),
    ...(typeof node.text === 'string' ? { text: node.text } : {}),
    ...(marks !== undefined && marks.length > 0 ? { marks } : {}),
    ...(content !== undefined && content.length > 0 ? { content } : {}),
  };
}

/**
 * Converts TipTap `JSONContent` (from `editor.getJSON()`) back into a pure
 * `@qrim/markdown` `ProseMirrorNodeJson` ready for `proseMirrorDocToMarkdown`.
 */
export function tipTapJsonToProseMirror(doc: JSONContent): ProseMirrorNodeJson {
  return normalizeNodeFromTipTap(doc);
}
