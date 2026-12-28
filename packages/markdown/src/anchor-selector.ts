import { extractBlockIds } from './block-ids';
import { parseQrimMarkdown } from './index';

/** W3C-inspired TextQuoteSelector for resilient block anchor fallback. */
export interface AnnotationTextQuoteSelector {
  readonly exact: string;
  readonly prefix?: string;
  readonly suffix?: string;
}

/** Input anchor descriptor stored on an annotation. */
export interface AnnotationAnchorInput {
  readonly blockId?: string | null;
  readonly selector?: AnnotationTextQuoteSelector | null;
}

/** Result of resolving an annotation anchor against a Markdown document. */
export interface ResolvedAnnotationAnchor {
  readonly resolvedBlockId: string | null;
  readonly orphaned: boolean;
  readonly matchedBy: 'block_id' | 'text_quote_selector' | 'none';
}

function normalizeWhitespace(value: string): string {
  return value.replace(/\s+/g, ' ').trim();
}

function scoreSelectorMatch(
  blockText: string,
  fullText: string,
  blockOffset: number,
  selector: AnnotationTextQuoteSelector,
): number {
  const exact = normalizeWhitespace(selector.exact);
  if (exact.length === 0) {
    return -1;
  }

  const normalizedBlock = normalizeWhitespace(blockText);
  const idxInBlock = normalizedBlock.indexOf(exact);
  if (idxInBlock === -1) {
    return -1;
  }

  let score = 1;
  const idxInFull = fullText.indexOf(exact, Math.max(0, blockOffset));
  const matchPos = idxInFull !== -1 ? idxInFull : blockOffset + idxInBlock;

  if (selector.prefix !== undefined && selector.prefix.length > 0) {
    const normalizedPrefix = normalizeWhitespace(selector.prefix);
    const before = fullText.slice(Math.max(0, matchPos - normalizedPrefix.length - 16), matchPos);
    if (before.endsWith(normalizedPrefix) || before.includes(normalizedPrefix)) {
      score += 2;
    }
  }

  if (selector.suffix !== undefined && selector.suffix.length > 0) {
    const normalizedSuffix = normalizeWhitespace(selector.suffix);
    const afterStart = matchPos + exact.length;
    const after = fullText.slice(afterStart, afterStart + normalizedSuffix.length + 16);
    if (after.startsWith(normalizedSuffix) || after.includes(normalizedSuffix)) {
      score += 2;
    }
  }

  return score;
}

/**
 * Resolve an annotation anchor against a Qrim Markdown document.
 *
 * Resolution order (`ADR-0014` + `Spec 03`):
 * 1. Exact `{#block-id}` match against extracted document blocks.
 * 2. Fallback to `TextQuoteSelector` (`exact` disambiguated by `prefix` / `suffix`).
 * 3. Return `{ resolvedBlockId: null, orphaned: true }` so notes are preserved in
 *    the "Archived Notes" footer when upstream course text changes.
 */
export function resolveAnnotationAnchor(
  markdown: string,
  anchor: AnnotationAnchorInput,
): ResolvedAnnotationAnchor {
  const parsed = parseQrimMarkdown(markdown);
  const { blocks } = extractBlockIds(parsed.ast);

  const targetBlockId = anchor.blockId?.trim();
  if (targetBlockId && targetBlockId.length > 0) {
    const directMatch = blocks.find((b) => b.blockId === targetBlockId);
    if (directMatch) {
      return {
        resolvedBlockId: directMatch.blockId,
        orphaned: false,
        matchedBy: 'block_id',
      };
    }
  }

  const selector = anchor.selector;
  if (selector && normalizeWhitespace(selector.exact).length > 0) {
    const normalizedBlocks = blocks.map((b) => normalizeWhitespace(b.text));
    const fullText = normalizedBlocks.join('\n');
    let offset = 0;
    let bestScore = -1;
    let bestBlockId: string | null = null;

    for (let i = 0; i < blocks.length; i++) {
      const block = blocks[i];
      const blockText = normalizedBlocks[i];
      if (!block || blockText === undefined) {
        continue;
      }
      const score = scoreSelectorMatch(blockText, fullText, offset, selector);
      if (score > bestScore) {
        bestScore = score;
        bestBlockId = block.blockId;
      }
      offset += blockText.length + 1;
    }

    if (bestBlockId !== null && bestScore > 0) {
      return {
        resolvedBlockId: bestBlockId,
        orphaned: false,
        matchedBy: 'text_quote_selector',
      };
    }
  }

  return {
    resolvedBlockId: null,
    orphaned: true,
    matchedBy: 'none',
  };
}
