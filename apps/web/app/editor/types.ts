import type { ProseMirrorAttrValue, ProseMirrorNodeJson } from '@qrim/markdown';
import { type CourseExerciseSpec, CourseExerciseSpecSchema } from '@qrim/shared';
import type { TypedAnswerOutcome } from '@qrim/shared';

/** Structured payload emitted when a learner taps a `:word[...]` lexicon chip. */
export type WordRefPayload = {
  label: string;
  sense: string | null;
  attributes: Readonly<Record<string, string>>;
};

/** Structured payload emitted when a learner taps a `:theory[...]` pill or `Why?` trigger. */
export type TheoryRefPayload = {
  label: string;
  ref: string | null;
  attributes: Readonly<Record<string, string>>;
};

/** Structured payload emitted when a learner checks or reveals an inline course exercise. */
export type ExerciseAttemptPayload = {
  exerciseId: string;
  blockId?: string;
  spec: CourseExerciseSpec;
  answerGiven: string;
  correct: boolean;
  outcome: TypedAnswerOutcome;
  attempts: number;
  revealedAnswer: boolean;
};

/** Simple inline formatted span for rendering clean exercise prompts without raw Markdown markers. */
export type PromptTextSegment = {
  kind: 'text' | 'bold' | 'italic' | 'code';
  text: string;
};

const SAFE_SCHEMES = new Set(['http:', 'https:', 'mailto:']);
const EXPLICIT_SCHEME_RE = /^[a-zA-Z][a-zA-Z\d+.-]*:/;

/**
 * Validates href/src URLs coming from Markdown ASTs.
 * Rejects dangerous schemes (`javascript:`, `vbscript:`, `data:`, etc.) while allowing
 * standard web links (`http:`, `https:`, `mailto:`) and relative/fragment paths.
 */
export function sanitizeUrl(raw: string | null | undefined): string | null {
  if (typeof raw !== 'string') {
    return null;
  }
  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    return null;
  }
  if (
    trimmed.startsWith('/') ||
    trimmed.startsWith('./') ||
    trimmed.startsWith('../') ||
    trimmed.startsWith('#') ||
    trimmed.startsWith('?')
  ) {
    return trimmed;
  }
  if (!EXPLICIT_SCHEME_RE.test(trimmed)) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    return SAFE_SCHEMES.has(parsed.protocol.toLowerCase()) ? trimmed : null;
  } catch {
    return null;
  }
}

export function getStringAttr(
  attrs: Readonly<Record<string, ProseMirrorAttrValue>> | undefined,
  key: string,
): string | null {
  if (!attrs) {
    return null;
  }
  const value = attrs[key];
  return typeof value === 'string' ? value : null;
}

export function getNumberAttr(
  attrs: Readonly<Record<string, ProseMirrorAttrValue>> | undefined,
  key: string,
): number | null {
  if (!attrs) {
    return null;
  }
  const value = attrs[key];
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

export function getBooleanAttr(
  attrs: Readonly<Record<string, ProseMirrorAttrValue>> | undefined,
  key: string,
): boolean | null {
  if (!attrs) {
    return null;
  }
  const value = attrs[key];
  return typeof value === 'boolean' ? value : null;
}

export function getStringRecordAttr(
  attrs: Readonly<Record<string, ProseMirrorAttrValue>> | undefined,
  key: string,
): Readonly<Record<string, string>> {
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

export function getBlockId(
  attrs: Readonly<Record<string, ProseMirrorAttrValue>> | undefined,
): string | null {
  const value = getStringAttr(attrs, 'blockId');
  return value !== null && value.length > 0 ? value : null;
}

export function extractWordRefPayload(
  attrs: Readonly<Record<string, ProseMirrorAttrValue>> | undefined,
): WordRefPayload {
  const raw = attrs ?? {};
  const label = getStringAttr(raw, 'label') ?? '';
  const sense = getStringAttr(raw, 'sense');
  const attributes: Record<string, string> = {};
  for (const [key, val] of Object.entries(raw)) {
    if (key !== 'label' && key !== 'sense' && typeof val === 'string') {
      attributes[key] = val;
    }
  }
  return { label, sense, attributes };
}

export function extractTheoryRefPayload(
  attrs: Readonly<Record<string, ProseMirrorAttrValue>> | undefined,
): TheoryRefPayload {
  const raw = attrs ?? {};
  const label = getStringAttr(raw, 'label') ?? '';
  const ref = getStringAttr(raw, 'ref');
  const attributes: Record<string, string> = {};
  for (const [key, val] of Object.entries(raw)) {
    if (key !== 'label' && key !== 'ref' && typeof val === 'string') {
      attributes[key] = val;
    }
  }
  return { label, ref, attributes };
}

export function extractExerciseSpec(
  attrs: Readonly<Record<string, ProseMirrorAttrValue>> | undefined,
): CourseExerciseSpec | null {
  if (!attrs || attrs.valid === false) {
    return null;
  }
  const parsed = CourseExerciseSpecSchema.safeParse(attrs.spec);
  return parsed.success ? parsed.data : null;
}

export function getTableAlignments(
  attrs: Readonly<Record<string, ProseMirrorAttrValue>> | undefined,
): ReadonlyArray<'left' | 'center' | 'right' | null> {
  const raw = attrs?.align;
  if (!Array.isArray(raw)) {
    return [];
  }
  return raw.map((entry) =>
    entry === 'left' || entry === 'center' || entry === 'right' ? entry : null,
  );
}

/**
 * Splits a short inline exercise prompt (e.g. `Complete *manger*:`) into structured spans
 * so learners never see raw `*`, `**`, or backtick Markdown markers.
 */
export function parseInlinePromptSegments(input: string): ReadonlyArray<PromptTextSegment> {
  const segments: PromptTextSegment[] = [];
  const pattern = /(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g;
  let lastIndex = 0;

  for (const match of input.matchAll(pattern)) {
    const start = match.index ?? 0;
    const token = match[0];
    if (start > lastIndex) {
      segments.push({ kind: 'text', text: input.slice(lastIndex, start) });
    }
    if (token.startsWith('**') && token.endsWith('**') && token.length > 4) {
      segments.push({ kind: 'bold', text: token.slice(2, -2) });
    } else if (token.startsWith('*') && token.endsWith('*') && token.length > 2) {
      segments.push({ kind: 'italic', text: token.slice(1, -1) });
    } else if (token.startsWith('`') && token.endsWith('`') && token.length > 2) {
      segments.push({ kind: 'code', text: token.slice(1, -1) });
    } else {
      segments.push({ kind: 'text', text: token });
    }
    lastIndex = start + token.length;
  }

  if (lastIndex < input.length) {
    segments.push({ kind: 'text', text: input.slice(lastIndex) });
  }

  return segments.length > 0 ? segments : [{ kind: 'text', text: input }];
}

/** Collects plain readable text from a ProseMirror node subtree (used for accessible labels). */
export function collectNodePlainText(node: ProseMirrorNodeJson): string {
  if (typeof node.text === 'string') {
    return node.text;
  }
  if (node.type === 'wordRef' || node.type === 'theoryRef' || node.type === 'inlineDirective') {
    return getStringAttr(node.attrs, 'label') ?? '';
  }
  if (!node.content) {
    return '';
  }
  return node.content.map((child) => collectNodePlainText(child)).join('');
}

/** Normalizes a container directive name (e.g. `cultural-note`) into a readable heading. */
export function humanizeDirectiveLabel(name: string): string {
  const words = name
    .trim()
    .split(/[-_\s]+/)
    .filter((word) => word.length > 0);
  if (words.length === 0) {
    return 'Note';
  }
  return words.map((word) => `${word.charAt(0).toUpperCase()}${word.slice(1)}`).join(' ');
}
