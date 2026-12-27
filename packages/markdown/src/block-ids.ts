import { BLOCK_ID_PATTERN } from '@qrim/shared';
import type { MarkdownRoot } from './index';
import type { MarkdownDiagnostic } from './manifest';

/** Valid pattern for explicit `{#block-id}` tokens and block anchors. */
export const BLOCK_ID_REGEX: RegExp = BLOCK_ID_PATTERN;

const TRAILING_BLOCK_ID_TOKEN = /(\s*)\{#([^\s{}]+)\}\s*$/;
const AUTO_BLOCK_ID_PATTERN = /^auto-[a-z-]+-\d+$/;

/** Structural block kinds tracked during `{#block-id}` extraction. */
export type BlockKind =
  | 'heading'
  | 'paragraph'
  | 'blockquote'
  | 'bullet-list'
  | 'ordered-list'
  | 'list-item'
  | 'code-block'
  | 'table'
  | 'audio'
  | 'exercise'
  | 'directive';

/** Metadata for a single block node anchored by an explicit or fallback block ID. */
export interface ExtractedBlock {
  readonly blockId: string;
  readonly explicit: boolean;
  readonly kind: BlockKind;
  readonly line: number;
  readonly text: string;
}

/** Result of extracting and validating `{#block-id}` tokens across an mdast tree. */
export interface BlockIdExtractionResult {
  readonly blocks: ReadonlyArray<ExtractedBlock>;
  readonly explicitIds: ReadonlySet<string>;
  readonly nodeIds: ReadonlyMap<object, string>;
  readonly claimedParagraphs: ReadonlySet<object>;
  readonly diagnostics: ReadonlyArray<MarkdownDiagnostic>;
}

/** Result of checking a text string for a trailing `{#block-id}` token. */
export interface TrailingBlockIdResult {
  readonly text: string;
  readonly blockId: string | null;
  readonly invalidToken: string | null;
}

interface PositionPointLike {
  readonly line?: number;
  readonly column?: number;
  readonly offset?: number;
}

interface MdastNodeLike {
  readonly type: string;
  readonly name?: unknown;
  readonly ordered?: unknown;
  readonly attributes?: unknown;
  readonly value?: unknown;
  readonly children?: unknown;
  readonly position?: {
    readonly start?: PositionPointLike;
    readonly end?: PositionPointLike;
  };
}

function isMdastNode(value: unknown): value is MdastNodeLike {
  return (
    typeof value === 'object' && value !== null && 'type' in value && typeof value.type === 'string'
  );
}

/** Return true when `id` matches the canonical Qrim block-ID pattern. */
export function isValidBlockId(id: string): boolean {
  return BLOCK_ID_REGEX.test(id);
}

/** Return true when `id` was generated as a deterministic `auto-<kind>-<index>` fallback. */
export function isAutoBlockId(id: string): boolean {
  return AUTO_BLOCK_ID_PATTERN.test(id);
}

/**
 * Strip a trailing `{#block-id}` token from `text` when valid.
 * If a trailing `{#...}` token is present but invalid, `invalidToken` is returned and
 * `text` is left unmodified so callers can surface a diagnostic without silent data loss.
 */
export function stripTrailingBlockId(text: string): TrailingBlockIdResult {
  const match = TRAILING_BLOCK_ID_TOKEN.exec(text);
  if (!match) {
    return { text, blockId: null, invalidToken: null };
  }
  const candidate = match[2];
  if (candidate === undefined) {
    return { text, blockId: null, invalidToken: null };
  }
  if (!isValidBlockId(candidate)) {
    return { text, blockId: null, invalidToken: candidate };
  }
  const withoutToken = text.slice(0, match.index);
  return {
    text: withoutToken,
    blockId: candidate,
    invalidToken: null,
  };
}

/**
 * Identify the child paragraph whose trailing `{#block-id}` belongs to an enclosing
 * `blockquote` or `listItem`.
 * - For `blockquote`: last direct child when it is a `paragraph`.
 * - For `listItem`: last direct `paragraph` before any nested `list`.
 */
export function findBlockIdOwnerParagraph(node: object): object | null {
  if (!isMdastNode(node) || !Array.isArray(node.children)) {
    return null;
  }

  if (node.type === 'blockquote') {
    const last = node.children[node.children.length - 1];
    if (isMdastNode(last) && last.type === 'paragraph') {
      return last;
    }
    return null;
  }

  if (node.type === 'listItem') {
    let candidate: object | null = null;
    for (const child of node.children) {
      if (!isMdastNode(child)) {
        continue;
      }
      if (child.type === 'list') {
        break;
      }
      if (child.type === 'paragraph') {
        candidate = child;
      }
    }
    return candidate;
  }

  return null;
}

function getDirectiveIdAttribute(node: MdastNodeLike): string | null {
  if (typeof node.attributes !== 'object' || node.attributes === null) {
    return null;
  }
  if (!('id' in node.attributes)) {
    return null;
  }
  const rawId = (node.attributes as Record<string, unknown>).id;
  if (typeof rawId !== 'string') {
    return null;
  }
  const trimmed = rawId.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function extractTrailingIdFromInlineContainer(node: MdastNodeLike): TrailingBlockIdResult {
  if (!Array.isArray(node.children) || node.children.length === 0) {
    return { text: '', blockId: null, invalidToken: null };
  }
  const last = node.children[node.children.length - 1];
  if (!isMdastNode(last) || last.type !== 'text' || typeof last.value !== 'string') {
    return { text: '', blockId: null, invalidToken: null };
  }
  return stripTrailingBlockId(last.value);
}

function collectPlainText(node: unknown, stripTrailingId: boolean): string {
  if (!isMdastNode(node)) {
    return '';
  }
  if (typeof node.value === 'string') {
    return stripTrailingId ? stripTrailingBlockId(node.value).text : node.value;
  }
  if (!Array.isArray(node.children)) {
    return '';
  }
  const parts: string[] = [];
  for (let i = 0; i < node.children.length; i++) {
    const child = node.children[i];
    const isLast = i === node.children.length - 1;
    const part = collectPlainText(child, stripTrailingId && isLast);
    if (part.length > 0) {
      parts.push(part);
    }
  }
  return parts.join('');
}

function getNodeLine(node: MdastNodeLike): number {
  return node.position?.start?.line ?? 1;
}

function getBlockKind(node: MdastNodeLike): BlockKind | null {
  switch (node.type) {
    case 'heading':
      return 'heading';
    case 'paragraph':
      return 'paragraph';
    case 'blockquote':
      return 'blockquote';
    case 'list':
      return node.ordered === true ? 'ordered-list' : 'bullet-list';
    case 'listItem':
      return 'list-item';
    case 'code':
      return 'code-block';
    case 'table':
      return 'table';
    case 'leafDirective':
      return node.name === 'audio' ? 'audio' : 'directive';
    case 'containerDirective':
      return node.name === 'exercise' ? 'exercise' : 'directive';
    default:
      return null;
  }
}

/**
 * Walk an mdast document without mutating it, extracting trailing `{#block-id}` tokens and
 * directive `id` attributes, assigning deterministic `auto-<kind>-<index>` fallback IDs, and
 * emitting structured diagnostics for invalid or duplicate explicit IDs.
 */
export function extractBlockIds(ast: MarkdownRoot): BlockIdExtractionResult {
  const blocks: ExtractedBlock[] = [];
  const explicitIds = new Set<string>();
  const firstSeenLine = new Map<string, number>();
  const nodeIds = new Map<object, string>();
  const claimedParagraphs = new Set<object>();
  const diagnostics: MarkdownDiagnostic[] = [];
  const counters = new Map<BlockKind, number>();

  const nextAutoId = (kind: BlockKind): string => {
    const next = (counters.get(kind) ?? 0) + 1;
    counters.set(kind, next);
    return `auto-${kind}-${next}`;
  };

  const registerExplicitId = (
    id: string,
    line: number,
    kind: BlockKind,
  ): { readonly blockId: string; readonly explicit: boolean } => {
    const existingLine = firstSeenLine.get(id);
    if (existingLine !== undefined) {
      diagnostics.push({
        code: 'duplicate_block_id',
        severity: 'error',
        message: `Duplicate explicit block ID "${id}" (first defined on line ${existingLine})`,
        line,
        blockId: id,
      });
      return { blockId: nextAutoId(kind), explicit: false };
    }
    firstSeenLine.set(id, line);
    explicitIds.add(id);
    return { blockId: id, explicit: true };
  };

  const reportInvalidId = (token: string, line: number): void => {
    diagnostics.push({
      code: 'invalid_block_id',
      severity: 'error',
      message: `Invalid block ID "${token}". Expected 2–80 chars matching ${BLOCK_ID_REGEX.source}`,
      line,
      blockId: token,
    });
  };

  const walk = (node: unknown, insideTableCell: boolean): void => {
    if (!isMdastNode(node)) {
      return;
    }

    const line = getNodeLine(node);

    // Inline directives do not receive auto-* block IDs, but explicit id attributes are validated.
    if (node.type === 'textDirective') {
      const explicitAttrId = getDirectiveIdAttribute(node);
      if (explicitAttrId !== null) {
        if (!isValidBlockId(explicitAttrId)) {
          reportInvalidId(explicitAttrId, line);
        } else {
          const existingLine = firstSeenLine.get(explicitAttrId);
          if (existingLine !== undefined) {
            diagnostics.push({
              code: 'duplicate_block_id',
              severity: 'error',
              message: `Duplicate explicit block ID "${explicitAttrId}" (first defined on line ${existingLine})`,
              line,
              blockId: explicitAttrId,
            });
          } else {
            firstSeenLine.set(explicitAttrId, line);
            explicitIds.add(explicitAttrId);
            nodeIds.set(node, explicitAttrId);
          }
        }
      }
      return;
    }

    const kind = insideTableCell ? null : getBlockKind(node);
    if (kind !== null) {
      let resolved: { readonly blockId: string; readonly explicit: boolean } | null = null;
      let text = '';

      if (kind === 'heading' || kind === 'paragraph') {
        const claimedByParent = claimedParagraphs.has(node);
        if (!claimedByParent) {
          const trailing = extractTrailingIdFromInlineContainer(node);
          if (trailing.invalidToken !== null) {
            reportInvalidId(trailing.invalidToken, line);
          }
          if (trailing.blockId !== null) {
            resolved = registerExplicitId(trailing.blockId, line, kind);
          }
        }
        text = collectPlainText(node, !claimedByParent).trim();
      } else if (kind === 'blockquote' || kind === 'list-item') {
        const ownerPara = findBlockIdOwnerParagraph(node);
        if (ownerPara !== null && isMdastNode(ownerPara)) {
          const trailing = extractTrailingIdFromInlineContainer(ownerPara);
          if (trailing.invalidToken !== null) {
            reportInvalidId(trailing.invalidToken, getNodeLine(ownerPara));
          }
          if (trailing.blockId !== null) {
            claimedParagraphs.add(ownerPara);
            resolved = registerExplicitId(trailing.blockId, getNodeLine(ownerPara), kind);
          }
          text = collectPlainText(ownerPara, true).trim();
        } else {
          text = collectPlainText(node, true).trim();
        }
      } else if (kind === 'audio' || kind === 'exercise' || kind === 'directive') {
        const explicitAttrId = getDirectiveIdAttribute(node);
        if (explicitAttrId !== null) {
          if (!isValidBlockId(explicitAttrId)) {
            reportInvalidId(explicitAttrId, line);
          } else {
            resolved = registerExplicitId(explicitAttrId, line, kind);
          }
        }
        text = kind === 'audio' ? '' : collectPlainText(node, false).trim();
      } else if (kind === 'code-block') {
        text = typeof node.value === 'string' ? node.value : '';
      }

      const finalEntry = resolved ?? { blockId: nextAutoId(kind), explicit: false };
      nodeIds.set(node, finalEntry.blockId);
      blocks.push({
        blockId: finalEntry.blockId,
        explicit: finalEntry.explicit,
        kind,
        line,
        text,
      });
    }

    // Do not walk parsed Markdown children of `:::exercise` blocks because their body is YAML.
    if (node.type === 'containerDirective' && node.name === 'exercise') {
      return;
    }

    if (Array.isArray(node.children)) {
      const childInsideTableCell = insideTableCell || node.type === 'tableCell';
      for (const child of node.children) {
        walk(child, childInsideTableCell);
      }
    }
  };

  walk(ast, false);

  return {
    blocks,
    explicitIds,
    nodeIds,
    claimedParagraphs,
    diagnostics,
  };
}
