import remarkDirective from 'remark-directive';
import remarkGfm from 'remark-gfm';
import remarkParse from 'remark-parse';
import { unified } from 'unified';

const parser = unified().use(remarkParse).use(remarkGfm).use(remarkDirective);

/** Parsed mdast root node returned by the Qrim Markdown parser. */
export type MarkdownRoot = ReturnType<typeof parser.parse>;

/** Directive syntactic form produced by `remark-directive`. */
export type DirectiveKind = 'textDirective' | 'leafDirective' | 'containerDirective';

/** Normalized metadata extracted from a Qrim Markdown directive node. */
export interface DirectiveRef {
  readonly kind: DirectiveKind;
  readonly name: string;
  readonly label: string;
  readonly attributes: Readonly<Record<string, string>>;
}

/** Structured parse result containing the raw mdast and extracted Qrim directives. */
export interface ParsedDocument {
  readonly ast: MarkdownRoot;
  readonly wordRefs: ReadonlyArray<DirectiveRef>;
  readonly theoryRefs: ReadonlyArray<DirectiveRef>;
  readonly audioBlocks: ReadonlyArray<DirectiveRef>;
  readonly exercises: ReadonlyArray<DirectiveRef>;
}

interface AstNodeLike {
  readonly type: string;
  readonly name?: unknown;
  readonly attributes?: unknown;
  readonly value?: unknown;
  readonly children?: unknown;
}

interface DirectiveBuckets {
  readonly wordRefs: DirectiveRef[];
  readonly theoryRefs: DirectiveRef[];
  readonly audioBlocks: DirectiveRef[];
  readonly exercises: DirectiveRef[];
}

function isAstNode(value: unknown): value is AstNodeLike {
  return (
    typeof value === 'object' && value !== null && 'type' in value && typeof value.type === 'string'
  );
}

function isDirectiveKind(type: string): type is DirectiveKind {
  return type === 'textDirective' || type === 'leafDirective' || type === 'containerDirective';
}

function normalizeAttributes(raw: unknown): Readonly<Record<string, string>> {
  if (typeof raw !== 'object' || raw === null) {
    return {};
  }
  const attributes: Record<string, string> = {};
  for (const [key, val] of Object.entries(raw)) {
    if (typeof val === 'string') {
      attributes[key] = val;
    } else if (val === null) {
      attributes[key] = '';
    }
  }
  return attributes;
}

function collectText(node: unknown): string {
  if (!isAstNode(node)) {
    return '';
  }
  if (typeof node.value === 'string') {
    return node.value;
  }
  if (!Array.isArray(node.children)) {
    return '';
  }
  const parts: string[] = [];
  for (const child of node.children) {
    const text = collectText(child);
    if (text.length > 0) {
      parts.push(text);
    }
  }
  return parts.join(node.type === 'containerDirective' ? '\n' : '');
}

function walkNode(node: unknown, buckets: DirectiveBuckets): void {
  if (!isAstNode(node)) {
    return;
  }

  if (isDirectiveKind(node.type) && typeof node.name === 'string') {
    const ref: DirectiveRef = {
      kind: node.type,
      name: node.name,
      label: collectText(node),
      attributes: normalizeAttributes(node.attributes),
    };

    switch (node.name) {
      case 'word':
        buckets.wordRefs.push(ref);
        break;
      case 'theory':
        buckets.theoryRefs.push(ref);
        break;
      case 'audio':
        buckets.audioBlocks.push(ref);
        break;
      case 'exercise':
        buckets.exercises.push(ref);
        break;
      default:
        break;
    }
  }

  if (Array.isArray(node.children)) {
    for (const child of node.children) {
      walkNode(child, buckets);
    }
  }
}

export {
  type AnnotationAnchorInput,
  type AnnotationTextQuoteSelector,
  type ResolvedAnnotationAnchor,
  resolveAnnotationAnchor,
} from './anchor-selector';
export {
  BLOCK_ID_REGEX,
  type BlockIdExtractionResult,
  type BlockKind,
  type ExtractedBlock,
  extractBlockIds,
  findBlockIdOwnerParagraph,
  isAutoBlockId,
  isValidBlockId,
  stripTrailingBlockId,
  type TrailingBlockIdResult,
} from './block-ids';
export {
  type CourseExerciseParseResult,
  type CourseManifestParseResult,
  type DiagnosticSeverity,
  type MarkdownDiagnostic,
  type ParseExerciseOptions,
  parseCourseExercisePayload,
  parseCourseExerciseYaml,
  parseCourseManifest,
} from './manifest';
export {
  markdownToProseMirrorDoc,
  type ProseMirrorAttrValue,
  type ProseMirrorDocResult,
  type ProseMirrorMarkJson,
  type ProseMirrorNodeJson,
  proseMirrorDocToMarkdown,
} from './prosemirror';

/** Parse Qrim-flavored Markdown (GFM + directives) and extract structured directive references. */
export function parseQrimMarkdown(source: string): ParsedDocument {
  const ast = parser.parse(source);
  const buckets: DirectiveBuckets = {
    wordRefs: [],
    theoryRefs: [],
    audioBlocks: [],
    exercises: [],
  };

  walkNode(ast, buckets);

  return {
    ast,
    wordRefs: buckets.wordRefs,
    theoryRefs: buckets.theoryRefs,
    audioBlocks: buckets.audioBlocks,
    exercises: buckets.exercises,
  };
}
