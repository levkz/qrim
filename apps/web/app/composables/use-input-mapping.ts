import {
  BUILTIN_MAPPINGS,
  type InputMappingRules,
  type Mapping,
  resolveMappings,
} from '@qrim/input-mapping';
import { type ComputedRef, type MaybeRefOrGetter, computed, toValue } from 'vue';

export type ApplyMappingResult = {
  text: string;
  cursor: number;
  changed: boolean;
};

export type CaretInsertResult = {
  text: string;
  cursor: number;
};

export type UseInputMappingReturn = {
  languageCode: ComputedRef<string>;
  mapping: ComputedRef<Mapping>;
  pairs: ComputedRef<ReadonlyArray<readonly [string, string]>>;
  legendPairs: ComputedRef<ReadonlyArray<readonly [string, string]>>;
  accentCharacters: ComputedRef<ReadonlyArray<string>>;
  hasComposeRules: ComputedRef<boolean>;
  applyAt: (value: string, cursorUtf16: number) => ApplyMappingResult;
  insertAtCaret: (
    value: string,
    selectionStart: number,
    selectionEnd: number,
    char: string,
  ) => CaretInsertResult;
};

/**
 * Converts a UTF-16 code-unit offset (from DOM `selectionStart`) into a Unicode codepoint index
 * expected by `@qrim/input-mapping` `Mapping.applyAt`.
 */
export function utf16ToCodepointIndex(text: string, utf16Index: number): number {
  const clamped = Math.max(0, Math.min(text.length, Math.trunc(utf16Index)));
  return Array.from(text.slice(0, clamped)).length;
}

/**
 * Converts a Unicode codepoint index returned by `@qrim/input-mapping` `Mapping.applyAt`
 * back into a UTF-16 code-unit offset suitable for DOM `setSelectionRange`.
 */
export function codepointToUtf16Index(text: string, codepointIndex: number): number {
  if (codepointIndex <= 0) {
    return 0;
  }
  let utf16 = 0;
  let count = 0;
  for (const ch of text) {
    if (count >= codepointIndex) {
      break;
    }
    utf16 += ch.length;
    count += 1;
  }
  return utf16;
}

/**
 * Inserts `char` between `[selectionStart, selectionEnd]` using UTF-16 offsets and returns
 * the updated text and caret offset positioned immediately after the inserted text.
 */
export function insertAtCaret(
  value: string,
  selectionStart: number,
  selectionEnd: number,
  char: string,
): CaretInsertResult {
  const start = Math.max(0, Math.min(value.length, Math.trunc(selectionStart)));
  const end = Math.max(start, Math.min(value.length, Math.trunc(selectionEnd)));
  return {
    text: `${value.slice(0, start)}${char}${value.slice(end)}`,
    cursor: start + char.length,
  };
}

function lookupBuiltinRules(rawCode: string): InputMappingRules {
  const normalized = rawCode.trim().toLowerCase();
  if (normalized.length === 0) {
    return {};
  }
  const baseSubtag = normalized.split('-')[0] ?? normalized;
  return BUILTIN_MAPPINGS[normalized] ?? BUILTIN_MAPPINGS[baseSubtag] ?? {};
}

function filterPrimaryPairs(
  entries: ReadonlyArray<readonly [string, string]>,
): ReadonlyArray<readonly [string, string]> {
  const lowercaseReplacements = new Set(
    entries.map(([, replacement]) => replacement).filter((ch) => ch === ch.toLowerCase()),
  );
  const seen = new Set<string>();
  const result: Array<readonly [string, string]> = [];

  for (const [trigger, replacement] of entries) {
    if (trigger.length === 0 || replacement.length === 0 || trigger === replacement) {
      continue;
    }
    if (
      replacement !== replacement.toLowerCase() &&
      lowercaseReplacements.has(replacement.toLowerCase())
    ) {
      continue;
    }
    if (!seen.has(trigger)) {
      seen.add(trigger);
      result.push([trigger, replacement] as const);
    }
  }
  return result;
}

/**
 * Composable exposing `@qrim/input-mapping` compose triggers, UTF-16-safe `applyAt()`,
 * and touch-first `AccentScriptBar` characters for the active target language.
 */
export function useInputMapping(
  languageCodeInput: MaybeRefOrGetter<string>,
  overrideRules?: MaybeRefOrGetter<InputMappingRules | undefined>,
): UseInputMappingReturn {
  const languageCode = computed(() => toValue(languageCodeInput).trim().toLowerCase());

  const resolvedRules = computed<InputMappingRules>(() => {
    const builtin = lookupBuiltinRules(languageCode.value);
    const override = overrideRules ? toValue(overrideRules) : undefined;
    return override ? { ...builtin, ...override } : builtin;
  });

  const mapping = computed<Mapping>(() =>
    resolveMappings(
      lookupBuiltinRules(languageCode.value),
      overrideRules ? toValue(overrideRules) : undefined,
    ),
  );

  const pairs = computed<ReadonlyArray<readonly [string, string]>>(() => mapping.value.pairs());

  const legendPairs = computed<ReadonlyArray<readonly [string, string]>>(() =>
    filterPrimaryPairs(Object.entries(resolvedRules.value)),
  );

  const accentCharacters = computed<ReadonlyArray<string>>(() => {
    const seen = new Set<string>();
    const chars: string[] = [];
    for (const [, replacement] of legendPairs.value) {
      if (!seen.has(replacement)) {
        seen.add(replacement);
        chars.push(replacement);
      }
    }
    return chars;
  });

  const hasComposeRules = computed(() => pairs.value.length > 0);

  function applyAt(value: string, cursorUtf16: number): ApplyMappingResult {
    const codepointCursor = utf16ToCodepointIndex(value, cursorUtf16);
    const result = mapping.value.applyAt(value, codepointCursor);
    const nextUtf16Cursor = codepointToUtf16Index(result.text, result.cursor);
    return {
      text: result.text,
      cursor: nextUtf16Cursor,
      changed: result.text !== value,
    };
  }

  return {
    languageCode,
    mapping,
    pairs,
    legendPairs,
    accentCharacters,
    hasComposeRules,
    applyAt,
    insertAtCaret,
  };
}
