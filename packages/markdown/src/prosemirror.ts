import type { CourseExerciseSpec } from '@qrim/shared';
import type {
  AlignType,
  BlockContent,
  Heading,
  Link,
  List,
  ListItem,
  Paragraph,
  PhrasingContent,
  Root,
  Table,
  TableCell,
  TableRow,
  Text,
} from 'mdast';
import remarkDirective from 'remark-directive';
import remarkGfm from 'remark-gfm';
import remarkStringify from 'remark-stringify';
import { unified } from 'unified';
import { stringify as stringifyYaml } from 'yaml';
import {
  type ExtractedBlock,
  extractBlockIds,
  findBlockIdOwnerParagraph,
  isAutoBlockId,
  isValidBlockId,
  stripTrailingBlockId,
} from './block-ids';
import { parseQrimMarkdown } from './index';
import { type MarkdownDiagnostic, parseCourseExercisePayload } from './manifest';

/** JSON-serializable attribute value inside a pure ProseMirror document tree. */
export type ProseMirrorAttrValue =
  | string
  | number
  | boolean
  | null
  | ReadonlyArray<ProseMirrorAttrValue>
  | { readonly [key: string]: ProseMirrorAttrValue };

/** Pure JSON representation of a ProseMirror mark (no TipTap/DOM dependency). */
export interface ProseMirrorMarkJson {
  readonly type: string;
  readonly attrs?: Readonly<Record<string, ProseMirrorAttrValue>>;
}

/** Pure JSON representation of a ProseMirror node (no TipTap/DOM dependency). */
export interface ProseMirrorNodeJson {
  readonly type: string;
  readonly attrs?: Readonly<Record<string, ProseMirrorAttrValue>>;
  readonly content?: ReadonlyArray<ProseMirrorNodeJson>;
  readonly marks?: ReadonlyArray<ProseMirrorMarkJson>;
  readonly text?: string;
}

/** Output returned by {@link markdownToProseMirrorDoc}. */
export interface ProseMirrorDocResult {
  readonly doc: ProseMirrorNodeJson;
  readonly blocks: ReadonlyArray<ExtractedBlock>;
  readonly exercises: ReadonlyArray<CourseExerciseSpec>;
  readonly diagnostics: ReadonlyArray<MarkdownDiagnostic>;
}

interface PositionPointLike {
  readonly line?: number;
  readonly column?: number;
  readonly offset?: number;
}

interface MdastNodeLike {
  readonly type: string;
  readonly depth?: unknown;
  readonly name?: unknown;
  readonly lang?: unknown;
  readonly ordered?: unknown;
  readonly start?: unknown;
  readonly checked?: unknown;
  readonly align?: unknown;
  readonly url?: unknown;
  readonly alt?: unknown;
  readonly title?: unknown;
  readonly value?: unknown;
  readonly attributes?: unknown;
  readonly children?: unknown;
  readonly position?: {
    readonly start?: PositionPointLike;
    readonly end?: PositionPointLike;
  };
}

interface DirectiveMdastNode {
  readonly type: 'textDirective' | 'leafDirective';
  readonly name: string;
  readonly attributes: Record<string, string>;
  readonly children: PhrasingContent[];
}

const MARK_PRIORITY: ReadonlyArray<string> = ['link', 'bold', 'italic', 'strike', 'code'];

const stringifier = unified()
  .use(remarkStringify, {
    bullet: '-',
    emphasis: '*',
    strong: '*',
    fences: true,
    listItemIndent: 'one',
  })
  .use(remarkGfm)
  .use(remarkDirective);

function isMdastNode(value: unknown): value is MdastNodeLike {
  return (
    typeof value === 'object' && value !== null && 'type' in value && typeof value.type === 'string'
  );
}

function normalizeStringRecord(raw: unknown): Record<string, string> {
  if (typeof raw !== 'object' || raw === null) {
    return {};
  }
  const out: Record<string, string> = {};
  for (const [key, val] of Object.entries(raw)) {
    if (typeof val === 'string') {
      out[key] = val;
    } else if (val === null) {
      out[key] = '';
    }
  }
  return out;
}

function toProseMirrorAttrValue(value: unknown): ProseMirrorAttrValue {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') {
    return value;
  }
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : null;
  }
  if (Array.isArray(value)) {
    return value.map((item) => toProseMirrorAttrValue(item));
  }
  if (typeof value === 'object') {
    const out: Record<string, ProseMirrorAttrValue> = {};
    for (const [key, val] of Object.entries(value)) {
      if (val !== undefined) {
        out[key] = toProseMirrorAttrValue(val);
      }
    }
    return out;
  }
  return String(value);
}

function collectPlainText(node: unknown): string {
  if (!isMdastNode(node)) {
    return '';
  }
  if (typeof node.value === 'string') {
    return node.value;
  }
  if (!Array.isArray(node.children)) {
    return '';
  }
  return node.children.map((child) => collectPlainText(child)).join('');
}

function extractContainerBody(
  source: string,
  node: MdastNodeLike,
): { readonly rawBody: string; readonly baseLine: number } {
  const startOffset = node.position?.start?.offset;
  const endOffset = node.position?.end?.offset;
  const startLine = node.position?.start?.line ?? 1;
  if (startOffset === undefined || endOffset === undefined || endOffset <= startOffset) {
    return { rawBody: '', baseLine: startLine + 1 };
  }

  const slice = source.slice(startOffset, endOffset);
  const firstNewline = slice.indexOf('\n');
  if (firstNewline === -1) {
    return { rawBody: '', baseLine: startLine + 1 };
  }

  const afterOpen = slice.slice(firstNewline + 1);
  const withoutTrailingNewline = afterOpen.replace(/\r?\n$/, '');
  const lines = withoutTrailingNewline.split(/\r?\n/);
  const lastLine = lines[lines.length - 1];
  if (lastLine !== undefined && /^[ \t]*:{3,}[ \t]*$/.test(lastLine)) {
    lines.pop();
  }

  return {
    rawBody: lines.join('\n'),
    baseLine: startLine + 1,
  };
}

function convertInlineChildren(
  children: ReadonlyArray<unknown>,
  marks: ReadonlyArray<ProseMirrorMarkJson>,
  stripTrailingIdFromLast: boolean,
): ProseMirrorNodeJson[] {
  const out: ProseMirrorNodeJson[] = [];

  for (let i = 0; i < children.length; i++) {
    const child = children[i];
    if (!isMdastNode(child)) {
      continue;
    }
    const isLast = i === children.length - 1;

    switch (child.type) {
      case 'text': {
        if (typeof child.value !== 'string') {
          break;
        }
        const value =
          stripTrailingIdFromLast && isLast ? stripTrailingBlockId(child.value).text : child.value;
        if (value.length === 0) {
          break;
        }
        out.push({
          type: 'text',
          text: value,
          ...(marks.length > 0 ? { marks } : {}),
        });
        break;
      }
      case 'strong': {
        if (Array.isArray(child.children)) {
          out.push(...convertInlineChildren(child.children, [...marks, { type: 'bold' }], false));
        }
        break;
      }
      case 'emphasis': {
        if (Array.isArray(child.children)) {
          out.push(...convertInlineChildren(child.children, [...marks, { type: 'italic' }], false));
        }
        break;
      }
      case 'delete': {
        if (Array.isArray(child.children)) {
          out.push(...convertInlineChildren(child.children, [...marks, { type: 'strike' }], false));
        }
        break;
      }
      case 'inlineCode': {
        if (typeof child.value === 'string' && child.value.length > 0) {
          out.push({
            type: 'text',
            text: child.value,
            marks: [...marks, { type: 'code' }],
          });
        }
        break;
      }
      case 'link': {
        const href = typeof child.url === 'string' ? child.url : '';
        const title =
          typeof child.title === 'string' && child.title.length > 0 ? child.title : undefined;
        const linkMark: ProseMirrorMarkJson = {
          type: 'link',
          attrs: {
            href,
            ...(title !== undefined ? { title } : {}),
          },
        };
        if (Array.isArray(child.children)) {
          out.push(...convertInlineChildren(child.children, [...marks, linkMark], false));
        }
        break;
      }
      case 'break': {
        out.push({ type: 'hardBreak' });
        break;
      }
      case 'image': {
        const src = typeof child.url === 'string' ? child.url : '';
        const alt = typeof child.alt === 'string' ? child.alt : undefined;
        const title =
          typeof child.title === 'string' && child.title.length > 0 ? child.title : undefined;
        out.push({
          type: 'image',
          attrs: {
            src,
            ...(alt !== undefined ? { alt } : {}),
            ...(title !== undefined ? { title } : {}),
          },
        });
        break;
      }
      case 'textDirective': {
        const name = typeof child.name === 'string' ? child.name : '';
        const attrs = normalizeStringRecord(child.attributes);
        const label = collectPlainText(child);
        if (name === 'word') {
          const { sense, ...rest } = attrs;
          const nodeAttrs: Record<string, ProseMirrorAttrValue> = {
            label,
            sense: sense ?? null,
            ...rest,
          };
          out.push({
            type: 'wordRef',
            attrs: nodeAttrs,
            ...(marks.length > 0 ? { marks } : {}),
          });
        } else if (name === 'theory') {
          const { ref, ...rest } = attrs;
          const nodeAttrs: Record<string, ProseMirrorAttrValue> = {
            label,
            ref: ref ?? null,
            ...rest,
          };
          out.push({
            type: 'theoryRef',
            attrs: nodeAttrs,
            ...(marks.length > 0 ? { marks } : {}),
          });
        } else {
          out.push({
            type: 'inlineDirective',
            attrs: {
              name,
              label,
              attributes: attrs,
            },
            ...(marks.length > 0 ? { marks } : {}),
          });
        }
        break;
      }
      default:
        break;
    }
  }

  return out;
}

function getExplicitBlockIdAttr(
  attrs: Readonly<Record<string, ProseMirrorAttrValue>> | undefined,
): string | null {
  if (!attrs) {
    return null;
  }
  const raw = attrs.blockId;
  if (typeof raw !== 'string' || raw.length === 0 || isAutoBlockId(raw)) {
    return null;
  }
  return isValidBlockId(raw) ? raw : null;
}

function escapeDirectiveAttrValue(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\r?\n/g, '\\n');
}

function formatDirectiveAttributes(attrs: ReadonlyArray<readonly [string, string]>): string {
  if (attrs.length === 0) {
    return '';
  }
  const parts = attrs.map(([key, value]) => `${key}="${escapeDirectiveAttrValue(value)}"`);
  return `{${parts.join(' ')}}`;
}

function getStringAttr(
  attrs: Readonly<Record<string, ProseMirrorAttrValue>> | undefined,
  key: string,
): string | null {
  if (!attrs) {
    return null;
  }
  const value = attrs[key];
  return typeof value === 'string' ? value : null;
}

function getStringRecordAttr(
  attrs: Readonly<Record<string, ProseMirrorAttrValue>> | undefined,
  key: string,
): Record<string, string> {
  if (!attrs) {
    return {};
  }
  const value = attrs[key];
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return {};
  }
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(value)) {
    if (typeof v === 'string') {
      out[k] = v;
    }
  }
  return out;
}

function marksEqual(a: ProseMirrorMarkJson, b: ProseMirrorMarkJson): boolean {
  if (a.type !== b.type) {
    return false;
  }
  return JSON.stringify(a.attrs ?? {}) === JSON.stringify(b.attrs ?? {});
}

function hasMark(marks: ReadonlyArray<ProseMirrorMarkJson>, target: ProseMirrorMarkJson): boolean {
  return marks.some((mark) => marksEqual(mark, target));
}

function removeMark(
  marks: ReadonlyArray<ProseMirrorMarkJson>,
  target: ProseMirrorMarkJson,
): ProseMirrorMarkJson[] {
  return marks.filter((mark) => !marksEqual(mark, target));
}

function markPriorityIndex(type: string): number {
  const idx = MARK_PRIORITY.indexOf(type);
  return idx === -1 ? MARK_PRIORITY.length : idx;
}

function pmInlineNodeToMdastLeaf(node: ProseMirrorNodeJson): PhrasingContent | null {
  if (node.type === 'text') {
    const textNode: Text = { type: 'text', value: node.text ?? '' };
    return textNode;
  }
  if (node.type === 'hardBreak') {
    return { type: 'break' };
  }
  if (node.type === 'image') {
    const src = getStringAttr(node.attrs, 'src') ?? '';
    const alt = getStringAttr(node.attrs, 'alt');
    const title = getStringAttr(node.attrs, 'title');
    return {
      type: 'image',
      url: src,
      ...(alt !== null ? { alt } : {}),
      ...(title !== null ? { title } : {}),
    };
  }
  if (node.type === 'wordRef') {
    const attrs = node.attrs ?? {};
    const label = getStringAttr(attrs, 'label') ?? '';
    const directivesAttrs: Record<string, string> = {};
    for (const [key, val] of Object.entries(attrs)) {
      if (key === 'label' || val === null || typeof val !== 'string') {
        continue;
      }
      directivesAttrs[key] = val;
    }
    const directiveNode: DirectiveMdastNode = {
      type: 'textDirective',
      name: 'word',
      attributes: directivesAttrs,
      children: label.length > 0 ? [{ type: 'text', value: label }] : [],
    };
    return directiveNode as unknown as PhrasingContent;
  }
  if (node.type === 'theoryRef') {
    const attrs = node.attrs ?? {};
    const label = getStringAttr(attrs, 'label') ?? '';
    const directivesAttrs: Record<string, string> = {};
    for (const [key, val] of Object.entries(attrs)) {
      if (key === 'label' || val === null || typeof val !== 'string') {
        continue;
      }
      directivesAttrs[key] = val;
    }
    const directiveNode: DirectiveMdastNode = {
      type: 'textDirective',
      name: 'theory',
      attributes: directivesAttrs,
      children: label.length > 0 ? [{ type: 'text', value: label }] : [],
    };
    return directiveNode as unknown as PhrasingContent;
  }
  if (node.type === 'inlineDirective') {
    const name = getStringAttr(node.attrs, 'name') ?? '';
    const label = getStringAttr(node.attrs, 'label') ?? '';
    const attributes = getStringRecordAttr(node.attrs, 'attributes');
    const directiveNode: DirectiveMdastNode = {
      type: 'textDirective',
      name,
      attributes,
      children: label.length > 0 ? [{ type: 'text', value: label }] : [],
    };
    return directiveNode as unknown as PhrasingContent;
  }
  return null;
}

function wrapInMdastMark(mark: ProseMirrorMarkJson, children: PhrasingContent[]): PhrasingContent {
  switch (mark.type) {
    case 'bold':
      return { type: 'strong', children };
    case 'italic':
      return { type: 'emphasis', children };
    case 'strike':
      return { type: 'delete', children };
    case 'link': {
      const url = getStringAttr(mark.attrs, 'href') ?? '';
      const title = getStringAttr(mark.attrs, 'title');
      const linkNode: Link = {
        type: 'link',
        url,
        ...(title !== null ? { title } : {}),
        children,
      };
      return linkNode;
    }
    case 'code': {
      const codeValue = children
        .map((child) => ('value' in child && typeof child.value === 'string' ? child.value : ''))
        .join('');
      return { type: 'inlineCode', value: codeValue };
    }
    default:
      return children[0] ?? { type: 'text', value: '' };
  }
}

function buildMdastInline(nodes: ReadonlyArray<ProseMirrorNodeJson>): PhrasingContent[] {
  const result: PhrasingContent[] = [];
  let i = 0;

  while (i < nodes.length) {
    const current = nodes[i];
    if (!current) {
      i++;
      continue;
    }

    const marks = current.marks ?? [];
    if (marks.length === 0) {
      const leaf = pmInlineNodeToMdastLeaf(current);
      if (leaf) {
        result.push(leaf);
      }
      i++;
      continue;
    }

    // Group adjacent nodes sharing the highest-priority mark so nested formatting stays valid.
    let bestMark = marks[0];
    let bestRun = 0;
    for (const candidate of marks) {
      let runEnd = i;
      while (runEnd < nodes.length) {
        const probe = nodes[runEnd];
        if (!probe || !hasMark(probe.marks ?? [], candidate)) {
          break;
        }
        runEnd++;
      }
      const runLen = runEnd - i;
      if (
        bestMark === undefined ||
        runLen > bestRun ||
        (runLen === bestRun && markPriorityIndex(candidate.type) < markPriorityIndex(bestMark.type))
      ) {
        bestMark = candidate;
        bestRun = runLen;
      }
    }

    if (!bestMark || bestRun <= 0) {
      i++;
      continue;
    }

    const sliced: ProseMirrorNodeJson[] = [];
    for (let j = i; j < i + bestRun; j++) {
      const item = nodes[j];
      if (!item) {
        continue;
      }
      const remainingMarks = removeMark(item.marks ?? [], bestMark);
      sliced.push({
        ...item,
        marks: remainingMarks,
      });
    }

    const innerChildren = buildMdastInline(sliced);
    result.push(wrapInMdastMark(bestMark, innerChildren));
    i += bestRun;
  }

  return result;
}

function stringifyMdastRoot(children: ReadonlyArray<BlockContent>): string {
  const root: Root = { type: 'root', children: [...children] };
  return stringifier.stringify(root).replace(/\n$/, '');
}

function serializeCodeBlock(node: ProseMirrorNodeJson): string {
  const language = getStringAttr(node.attrs, 'language') ?? '';
  const code = (node.content ?? []).map((child) => child.text ?? '').join('');
  let maxBackticks = 2;
  for (const match of code.matchAll(/`+/g)) {
    if (match[0].length > maxBackticks) {
      maxBackticks = match[0].length;
    }
  }
  const fence = '`'.repeat(maxBackticks + 1);
  if (code.length === 0) {
    return `${fence}${language}\n${fence}`;
  }
  return `${fence}${language}\n${code}\n${fence}`;
}

function serializeAudioBlock(node: ProseMirrorNodeJson): string {
  const attrs = node.attrs ?? {};
  const entries: Array<readonly [string, string]> = [];
  const explicitId = getExplicitBlockIdAttr(attrs);
  if (explicitId !== null) {
    entries.push(['id', explicitId]);
  }
  const src = getStringAttr(attrs, 'src');
  if (src !== null) {
    entries.push(['src', src]);
  }
  const transcript = getStringAttr(attrs, 'transcript');
  if (transcript !== null) {
    entries.push(['transcript', transcript]);
  }
  for (const [key, val] of Object.entries(attrs)) {
    if (
      key === 'blockId' ||
      key === 'id' ||
      key === 'src' ||
      key === 'transcript' ||
      typeof val !== 'string'
    ) {
      continue;
    }
    entries.push([key, val]);
  }
  return `::audio${formatDirectiveAttributes(entries)}`;
}

function buildExerciseYamlFromSpec(
  specObj: Readonly<Record<string, ProseMirrorAttrValue>>,
  fenceKeys: ReadonlySet<string>,
): string {
  const bodyObj: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(specObj)) {
    if (fenceKeys.has(key) || val === undefined) {
      continue;
    }
    if (key === 'acceptedAnswers' && Array.isArray(val) && val.length === 0) {
      continue;
    }
    if (key === 'hints' && Array.isArray(val) && val.length === 0) {
      continue;
    }
    bodyObj[key] = val;
  }
  return stringifyYaml(bodyObj).trimEnd();
}

function isAttrRecord(
  value: ProseMirrorAttrValue | undefined,
): value is Readonly<Record<string, ProseMirrorAttrValue>> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function serializeExerciseBlock(node: ProseMirrorNodeJson): string {
  const attrs = node.attrs ?? {};
  const rawAttributes = getStringRecordAttr(attrs, 'attributes');
  const rawBody = getStringAttr(attrs, 'rawBody');
  const specVal = attrs.spec;
  const specObj = isAttrRecord(specVal) ? specVal : null;

  const fenceEntries: Array<readonly [string, string]> = [];
  if (Object.keys(rawAttributes).length > 0) {
    for (const [key, val] of Object.entries(rawAttributes)) {
      fenceEntries.push([key, val]);
    }
  } else if (specObj !== null) {
    const id = getExplicitBlockIdAttr(attrs) ?? getStringAttr(specObj, 'id');
    const type = getStringAttr(specObj, 'type');
    const theoryRef = getStringAttr(specObj, 'theoryRef');
    const canDoId = getStringAttr(specObj, 'canDoId');
    const senseRef = getStringAttr(specObj, 'senseRef');
    const skill = getStringAttr(specObj, 'skill');
    if (id !== null) {
      fenceEntries.push(['id', id]);
    }
    if (type !== null) {
      fenceEntries.push(['type', type]);
    }
    if (theoryRef !== null) {
      fenceEntries.push(['theory', theoryRef]);
    }
    if (canDoId !== null) {
      fenceEntries.push(['canDoId', canDoId]);
    }
    if (senseRef !== null) {
      fenceEntries.push(['senseRef', senseRef]);
    }
    if (skill !== null) {
      fenceEntries.push(['skill', skill]);
    }
  } else {
    const explicitId = getExplicitBlockIdAttr(attrs);
    if (explicitId !== null) {
      fenceEntries.push(['id', explicitId]);
    }
  }

  let body = '';
  if (rawBody !== null && rawBody.length > 0) {
    body = rawBody;
  } else if (specObj !== null) {
    body = buildExerciseYamlFromSpec(
      specObj,
      new Set(['id', 'type', 'theoryRef', 'canDoId', 'senseRef', 'skill']),
    );
  }

  const header = `:::exercise${formatDirectiveAttributes(fenceEntries)}`;
  if (body.length === 0) {
    return `${header}\n:::`;
  }
  return `${header}\n${body}\n:::`;
}

function serializeTable(node: ProseMirrorNodeJson): string {
  const alignRaw = node.attrs?.align;
  const align: AlignType[] | null = Array.isArray(alignRaw)
    ? alignRaw.map((entry) =>
        entry === 'left' || entry === 'center' || entry === 'right' ? entry : null,
      )
    : null;

  const rows: TableRow[] = [];
  for (const rowNode of node.content ?? []) {
    if (rowNode.type !== 'tableRow') {
      continue;
    }
    const cells: TableCell[] = [];
    for (const cellNode of rowNode.content ?? []) {
      const cellChildren = cellNode.content ?? [];
      const inlineNodes: ProseMirrorNodeJson[] = [];
      for (const child of cellChildren) {
        if (child.type === 'paragraph') {
          inlineNodes.push(...(child.content ?? []));
        } else {
          inlineNodes.push(child);
        }
      }
      cells.push({
        type: 'tableCell',
        children: buildMdastInline(inlineNodes),
      });
    }
    rows.push({ type: 'tableRow', children: cells });
  }

  const tableNode: Table = {
    type: 'table',
    ...(align !== null ? { align } : {}),
    children: rows,
  };
  return stringifyMdastRoot([tableNode]);
}

function findPmOwnerParagraphIndex(
  nodeType: 'blockquote' | 'listItem',
  children: ReadonlyArray<ProseMirrorNodeJson>,
): number {
  if (nodeType === 'blockquote') {
    const lastIdx = children.length - 1;
    return lastIdx >= 0 && children[lastIdx]?.type === 'paragraph' ? lastIdx : -1;
  }

  let candidate = -1;
  for (let i = 0; i < children.length; i++) {
    const child = children[i];
    if (!child) {
      continue;
    }
    if (child.type === 'bulletList' || child.type === 'orderedList') {
      break;
    }
    if (child.type === 'paragraph') {
      candidate = i;
    }
  }
  return candidate;
}

function serializeBlock(node: ProseMirrorNodeJson, ownerBlockId?: string | null): string {
  switch (node.type) {
    case 'heading': {
      const rawLevel = node.attrs?.level;
      const level =
        typeof rawLevel === 'number' && rawLevel >= 1 && rawLevel <= 6
          ? (Math.trunc(rawLevel) as 1 | 2 | 3 | 4 | 5 | 6)
          : 1;
      const heading: Heading = {
        type: 'heading',
        depth: level,
        children: buildMdastInline(node.content ?? []),
      };
      const base = stringifyMdastRoot([heading]);
      const explicitId = getExplicitBlockIdAttr(node.attrs);
      return explicitId !== null ? `${base} {#${explicitId}}` : base;
    }
    case 'paragraph': {
      const paragraph: Paragraph = {
        type: 'paragraph',
        children: buildMdastInline(node.content ?? []),
      };
      const base = stringifyMdastRoot([paragraph]);
      const explicitId = ownerBlockId ?? getExplicitBlockIdAttr(node.attrs);
      return explicitId !== null ? `${base} {#${explicitId}}` : base;
    }
    case 'blockquote': {
      const children = node.content ?? [];
      const explicitId = getExplicitBlockIdAttr(node.attrs);
      const ownerIdx = explicitId !== null ? findPmOwnerParagraphIndex('blockquote', children) : -1;
      const rendered = children
        .map((child, idx) => serializeBlock(child, idx === ownerIdx ? explicitId : undefined))
        .join('\n\n');
      return rendered
        .split('\n')
        .map((line) => (line.length > 0 ? `> ${line}` : '>'))
        .join('\n');
    }
    case 'bulletList':
    case 'orderedList': {
      const isOrdered = node.type === 'orderedList';
      const startVal = node.attrs?.start;
      const start =
        typeof startVal === 'number' && Number.isFinite(startVal) ? Math.trunc(startVal) : 1;
      const items = node.content ?? [];
      const renderedItems: string[] = [];

      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        if (!item) {
          continue;
        }
        const checked = item.attrs?.checked;
        const checkboxPrefix = checked === true ? '[x] ' : checked === false ? '[ ] ' : '';
        const marker = isOrdered ? `${start + i}. ` : `- ${checkboxPrefix}`;
        const indent = ' '.repeat(isOrdered ? marker.length : 2);
        const itemChildren = item.content ?? [];
        const explicitId = getExplicitBlockIdAttr(item.attrs);
        const ownerIdx =
          explicitId !== null ? findPmOwnerParagraphIndex('listItem', itemChildren) : -1;

        const childBlocks = itemChildren.map((child, idx) =>
          serializeBlock(child, idx === ownerIdx ? explicitId : undefined),
        );
        const joined = childBlocks.join('\n\n');
        const lines = joined.split('\n');
        const formattedLines = lines.map((line, lineIdx) => {
          if (lineIdx === 0) {
            return `${marker}${line}`;
          }
          return line.length > 0 ? `${indent}${line}` : '';
        });
        renderedItems.push(formattedLines.join('\n'));
      }

      return renderedItems.join('\n');
    }
    case 'codeBlock':
      return serializeCodeBlock(node);
    case 'horizontalRule':
      return '---';
    case 'table':
      return serializeTable(node);
    case 'audioBlock':
      return serializeAudioBlock(node);
    case 'exerciseBlock':
      return serializeExerciseBlock(node);
    case 'leafDirective': {
      const name = getStringAttr(node.attrs, 'name') ?? 'directive';
      const label = getStringAttr(node.attrs, 'label') ?? '';
      const rawAttrs = getStringRecordAttr(node.attrs, 'attributes');
      const entries = Object.entries(rawAttrs).map(([k, v]) => [k, v] as const);
      const labelPart = label.length > 0 ? `[${label}]` : '';
      return `::${name}${labelPart}${formatDirectiveAttributes(entries)}`;
    }
    case 'containerDirective': {
      const name = getStringAttr(node.attrs, 'name') ?? 'directive';
      const rawBody = getStringAttr(node.attrs, 'rawBody') ?? '';
      const rawAttrs = getStringRecordAttr(node.attrs, 'attributes');
      const entries = Object.entries(rawAttrs).map(([k, v]) => [k, v] as const);
      const header = `:::${name}${formatDirectiveAttributes(entries)}`;
      return rawBody.length > 0 ? `${header}\n${rawBody}\n:::` : `${header}\n:::`;
    }
    default:
      return '';
  }
}

/**
 * Parse Qrim Extended Markdown into a pure, runtime-agnostic ProseMirror JSON document tree,
 * extracting `{#block-id}` anchors and validating embedded `:::exercise` YAML payloads.
 */
export function markdownToProseMirrorDoc(markdown: string): ProseMirrorDocResult {
  const parsed = parseQrimMarkdown(markdown);
  const extraction = extractBlockIds(parsed.ast);
  const diagnostics: MarkdownDiagnostic[] = [...extraction.diagnostics];
  const exercises: CourseExerciseSpec[] = [];
  const blockList: ExtractedBlock[] = [...extraction.blocks];
  const explicitIds = new Set<string>(extraction.explicitIds);

  const blockIndexById = new Map<string, number>();
  for (let i = 0; i < blockList.length; i++) {
    const block = blockList[i];
    if (block) {
      blockIndexById.set(block.blockId, i);
    }
  }

  const convertBlockNode = (
    node: unknown,
    insideTableCell: boolean,
  ): ProseMirrorNodeJson | null => {
    if (!isMdastNode(node)) {
      return null;
    }

    const assignedId = extraction.nodeIds.get(node);

    switch (node.type) {
      case 'heading': {
        const rawDepth = node.depth;
        const level = typeof rawDepth === 'number' && rawDepth >= 1 && rawDepth <= 6 ? rawDepth : 1;
        const content = Array.isArray(node.children)
          ? convertInlineChildren(node.children, [], true)
          : [];
        return {
          type: 'heading',
          attrs: {
            level,
            ...(assignedId !== undefined ? { blockId: assignedId } : {}),
          },
          ...(content.length > 0 ? { content } : {}),
        };
      }
      case 'paragraph': {
        const shouldStripTrailing = !insideTableCell && !extraction.claimedParagraphs.has(node);
        const content = Array.isArray(node.children)
          ? convertInlineChildren(node.children, [], shouldStripTrailing)
          : [];
        return {
          type: 'paragraph',
          ...(!insideTableCell && assignedId !== undefined
            ? { attrs: { blockId: assignedId } }
            : {}),
          ...(content.length > 0 ? { content } : {}),
        };
      }
      case 'blockquote': {
        const ownerPara = findBlockIdOwnerParagraph(node);
        const children = Array.isArray(node.children) ? node.children : [];
        const content: ProseMirrorNodeJson[] = [];
        for (const child of children) {
          if (isMdastNode(child) && child.type === 'paragraph' && child === ownerPara) {
            const paraContent = Array.isArray(child.children)
              ? convertInlineChildren(child.children, [], extraction.claimedParagraphs.has(child))
              : [];
            const childId = extraction.nodeIds.get(child);
            content.push({
              type: 'paragraph',
              ...(childId !== undefined ? { attrs: { blockId: childId } } : {}),
              ...(paraContent.length > 0 ? { content: paraContent } : {}),
            });
            continue;
          }
          const converted = convertBlockNode(child, false);
          if (converted) {
            content.push(converted);
          }
        }
        return {
          type: 'blockquote',
          attrs: {
            ...(assignedId !== undefined ? { blockId: assignedId } : {}),
          },
          ...(content.length > 0 ? { content } : {}),
        };
      }
      case 'list': {
        const listNode = node as unknown as List;
        const ordered = listNode.ordered === true;
        const start = typeof listNode.start === 'number' ? listNode.start : 1;
        const content: ProseMirrorNodeJson[] = [];
        for (const item of listNode.children) {
          const converted = convertBlockNode(item, false);
          if (converted) {
            content.push(converted);
          }
        }
        return {
          type: ordered ? 'orderedList' : 'bulletList',
          attrs: {
            ...(ordered ? { start } : {}),
            ...(assignedId !== undefined ? { blockId: assignedId } : {}),
          },
          ...(content.length > 0 ? { content } : {}),
        };
      }
      case 'listItem': {
        const itemNode = node as unknown as ListItem;
        const ownerPara = findBlockIdOwnerParagraph(node);
        const content: ProseMirrorNodeJson[] = [];
        for (const child of itemNode.children) {
          if (isMdastNode(child) && child.type === 'paragraph' && child === ownerPara) {
            const paraContent = Array.isArray(child.children)
              ? convertInlineChildren(child.children, [], extraction.claimedParagraphs.has(child))
              : [];
            const childId = extraction.nodeIds.get(child);
            content.push({
              type: 'paragraph',
              ...(childId !== undefined ? { attrs: { blockId: childId } } : {}),
              ...(paraContent.length > 0 ? { content: paraContent } : {}),
            });
            continue;
          }
          const converted = convertBlockNode(child, false);
          if (converted) {
            content.push(converted);
          }
        }
        const checked = typeof itemNode.checked === 'boolean' ? itemNode.checked : undefined;
        return {
          type: 'listItem',
          attrs: {
            ...(assignedId !== undefined ? { blockId: assignedId } : {}),
            ...(checked !== undefined ? { checked } : {}),
          },
          ...(content.length > 0 ? { content } : {}),
        };
      }
      case 'code': {
        const codeText = typeof node.value === 'string' ? node.value : '';
        const language = typeof node.lang === 'string' && node.lang.length > 0 ? node.lang : null;
        return {
          type: 'codeBlock',
          attrs: {
            language,
            ...(assignedId !== undefined ? { blockId: assignedId } : {}),
          },
          ...(codeText.length > 0 ? { content: [{ type: 'text', text: codeText }] } : {}),
        };
      }
      case 'thematicBreak':
        return { type: 'horizontalRule' };
      case 'table': {
        const alignRaw = Array.isArray(node.align)
          ? node.align.map((entry) =>
              entry === 'left' || entry === 'center' || entry === 'right' ? entry : null,
            )
          : [];
        const rows = Array.isArray(node.children) ? node.children : [];
        const content: ProseMirrorNodeJson[] = [];
        for (let rowIdx = 0; rowIdx < rows.length; rowIdx++) {
          const row = rows[rowIdx];
          if (!isMdastNode(row) || row.type !== 'tableRow' || !Array.isArray(row.children)) {
            continue;
          }
          const cellType = rowIdx === 0 ? 'tableHeader' : 'tableCell';
          const cells: ProseMirrorNodeJson[] = [];
          for (const cell of row.children) {
            if (!isMdastNode(cell) || cell.type !== 'tableCell') {
              continue;
            }
            const inline = Array.isArray(cell.children)
              ? convertInlineChildren(cell.children, [], false)
              : [];
            cells.push({
              type: cellType,
              content: [
                {
                  type: 'paragraph',
                  ...(inline.length > 0 ? { content: inline } : {}),
                },
              ],
            });
          }
          content.push({ type: 'tableRow', content: cells });
        }
        return {
          type: 'table',
          attrs: {
            align: alignRaw,
            ...(assignedId !== undefined ? { blockId: assignedId } : {}),
          },
          ...(content.length > 0 ? { content } : {}),
        };
      }
      case 'leafDirective': {
        const name = typeof node.name === 'string' ? node.name : '';
        const attrs = normalizeStringRecord(node.attributes);
        if (name === 'audio') {
          const rest: Record<string, string> = {};
          for (const [key, val] of Object.entries(attrs)) {
            if (key !== 'id' && key !== 'src' && key !== 'transcript') {
              rest[key] = val;
            }
          }
          return {
            type: 'audioBlock',
            attrs: {
              ...(assignedId !== undefined ? { blockId: assignedId } : {}),
              src: attrs.src ?? '',
              ...(attrs.transcript !== undefined ? { transcript: attrs.transcript } : {}),
              ...rest,
            },
          };
        }
        return {
          type: 'leafDirective',
          attrs: {
            ...(assignedId !== undefined ? { blockId: assignedId } : {}),
            name,
            label: collectPlainText(node),
            attributes: attrs,
          },
        };
      }
      case 'containerDirective': {
        const name = typeof node.name === 'string' ? node.name : '';
        const attrs = normalizeStringRecord(node.attributes);
        const { rawBody, baseLine } = extractContainerBody(markdown, node);
        if (name === 'exercise') {
          const exerciseResult = parseCourseExercisePayload(rawBody, attrs, {
            baseLine,
            ...(assignedId !== undefined ? { blockId: assignedId } : {}),
          });
          diagnostics.push(...exerciseResult.diagnostics);

          let effectiveBlockId = assignedId;
          if (exerciseResult.ok) {
            exercises.push(exerciseResult.spec);
            if (
              effectiveBlockId !== undefined &&
              isAutoBlockId(effectiveBlockId) &&
              attrs.id === undefined
            ) {
              if (explicitIds.has(exerciseResult.spec.id)) {
                diagnostics.push({
                  code: 'duplicate_block_id',
                  severity: 'error',
                  message: `Duplicate explicit block ID "${exerciseResult.spec.id}"`,
                  line: node.position?.start?.line ?? baseLine,
                  blockId: exerciseResult.spec.id,
                });
              } else {
                const idx = blockIndexById.get(effectiveBlockId);
                explicitIds.add(exerciseResult.spec.id);
                effectiveBlockId = exerciseResult.spec.id;
                if (idx !== undefined) {
                  const prev = blockList[idx];
                  if (prev) {
                    blockList[idx] = {
                      ...prev,
                      blockId: exerciseResult.spec.id,
                      explicit: true,
                    };
                  }
                }
              }
            }
          }

          return {
            type: 'exerciseBlock',
            attrs: {
              ...(effectiveBlockId !== undefined ? { blockId: effectiveBlockId } : {}),
              valid: exerciseResult.ok,
              spec: exerciseResult.ok ? toProseMirrorAttrValue(exerciseResult.spec) : null,
              rawBody,
              attributes: attrs,
            },
          };
        }
        return {
          type: 'containerDirective',
          attrs: {
            ...(assignedId !== undefined ? { blockId: assignedId } : {}),
            name,
            rawBody,
            attributes: attrs,
          },
        };
      }
      default:
        return null;
    }
  };

  const content: ProseMirrorNodeJson[] = [];
  for (const child of parsed.ast.children) {
    const converted = convertBlockNode(child, false);
    if (converted) {
      content.push(converted);
    }
  }

  return {
    doc: {
      type: 'doc',
      ...(content.length > 0 ? { content } : {}),
    },
    blocks: blockList,
    exercises,
    diagnostics,
  };
}

/**
 * Serialize a pure ProseMirror JSON document tree back to Qrim Extended Markdown,
 * preserving explicit `{#block-id}` anchors, directives, marks, GFM tables, and `:::exercise` YAML.
 */
export function proseMirrorDocToMarkdown(doc: ProseMirrorNodeJson): string {
  const blocks = (doc.content ?? [])
    .map((child) => serializeBlock(child))
    .filter((segment) => segment.length > 0);
  if (blocks.length === 0) {
    return '';
  }
  return `${blocks.join('\n\n')}\n`;
}
