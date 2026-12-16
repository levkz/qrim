/** Keystroke trigger-to-replacement mapping dictionary. */
export type InputMappingRules = Readonly<Record<string, string>>;

interface CompiledRule {
  readonly key: string;
  readonly value: string;
  readonly keyCodepoints: ReadonlyArray<string>;
  readonly valueCodepoints: ReadonlyArray<string>;
}

function matchesSuffix(
  codepoints: ReadonlyArray<string>,
  cursor: number,
  keyCodepoints: ReadonlyArray<string>,
): boolean {
  const keyLength = keyCodepoints.length;
  if (cursor < keyLength) {
    return false;
  }
  const start = cursor - keyLength;
  for (let i = 0; i < keyLength; i++) {
    if (codepoints[start + i] !== keyCodepoints[i]) {
      return false;
    }
  }
  return true;
}

function compileRules(rules: InputMappingRules): ReadonlyArray<CompiledRule> {
  const compiled: CompiledRule[] = [];
  for (const [key, value] of Object.entries(rules)) {
    if (key.length === 0 || value.length === 0 || key === value) {
      continue;
    }
    compiled.push({
      key,
      value,
      keyCodepoints: Array.from(key),
      valueCodepoints: Array.from(value),
    });
  }

  // Sort longest codepoint keys first so longer triggers (e.g. `ae/` or `e//`) win over `e/`.
  compiled.sort((a, b) => {
    const lengthDiff = b.keyCodepoints.length - a.keyCodepoints.length;
    if (lengthDiff !== 0) {
      return lengthDiff;
    }
    return a.key < b.key ? -1 : a.key > b.key ? 1 : 0;
  });

  return compiled;
}

/** Longest-suffix compose mapping engine operating on Unicode codepoints. */
export class Mapping {
  private readonly rules: ReadonlyArray<CompiledRule>;

  constructor(rules: InputMappingRules) {
    this.rules = compileRules(rules);
  }

  /** Apply single-pass longest-suffix replacement at the end of `input`. */
  apply(input: string): string {
    const codepoints = Array.from(input);
    return this.applyAtCodepoints(codepoints, codepoints.length, input).text;
  }

  /**
   * Replace the longest matching trigger suffix ending at `cursorCodepointIndex`
   * without re-scanning earlier text, returning the updated text and cursor index.
   */
  applyAt(input: string, cursorCodepointIndex: number): { text: string; cursor: number } {
    const codepoints = Array.from(input);
    const clampedCursor = Number.isFinite(cursorCodepointIndex)
      ? Math.max(0, Math.min(codepoints.length, Math.trunc(cursorCodepointIndex)))
      : 0;
    return this.applyAtCodepoints(codepoints, clampedCursor, input);
  }

  /** Return all normalized `[trigger, replacement]` pairs sorted longest-first. */
  pairs(): ReadonlyArray<readonly [string, string]> {
    return this.rules.map((rule) => [rule.key, rule.value] as const);
  }

  private applyAtCodepoints(
    codepoints: ReadonlyArray<string>,
    cursor: number,
    originalInput: string,
  ): { text: string; cursor: number } {
    for (const rule of this.rules) {
      if (!matchesSuffix(codepoints, cursor, rule.keyCodepoints)) {
        continue;
      }
      const prefixEnd = cursor - rule.keyCodepoints.length;
      const nextCodepoints = [
        ...codepoints.slice(0, prefixEnd),
        ...rule.valueCodepoints,
        ...codepoints.slice(cursor),
      ];
      return {
        text: nextCodepoints.join(''),
        cursor: prefixEnd + rule.valueCodepoints.length,
      };
    }

    return { text: originalInput, cursor };
  }
}

/** Create a compiled {@link Mapping} instance from a rule dictionary. */
export function createMapping(rules: InputMappingRules): Mapping {
  return new Mapping(rules);
}

/** Merge multiple rule layers left-to-right so later layers override earlier ones. */
export function resolveMappings(...layers: ReadonlyArray<InputMappingRules | undefined>): Mapping {
  const merged: Record<string, string> = {};
  for (const layer of layers) {
    if (layer === undefined) {
      continue;
    }
    for (const [key, value] of Object.entries(layer)) {
      merged[key] = value;
    }
  }
  return createMapping(merged);
}

/** Platform default compose mappings keyed by BCP 47 language code. */
export const BUILTIN_MAPPINGS: Readonly<Record<string, InputMappingRules>> = {
  fr: {
    'e/': 'é',
    'e`': 'è',
    'e^': 'ê',
    'e"': 'ë',
    'a`': 'à',
    'a^': 'â',
    'c,': 'ç',
    'u`': 'ù',
    'u^': 'û',
    'o^': 'ô',
    'i^': 'î',
    'i"': 'ï',
    'o/': 'œ',
    'ae/': 'æ',
    'E/': 'É',
    'E`': 'È',
    'E^': 'Ê',
    'E"': 'Ë',
    'A`': 'À',
    'A^': 'Â',
    'C,': 'Ç',
    'U`': 'Ù',
    'U^': 'Û',
    'O^': 'Ô',
    'I^': 'Î',
    'I"': 'Ï',
    'O/': 'Œ',
    'AE/': 'Æ',
  },
};
