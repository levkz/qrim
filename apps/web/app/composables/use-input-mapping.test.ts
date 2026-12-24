import { describe, expect, it } from 'vitest';
import {
  codepointToUtf16Index,
  insertAtCaret,
  useInputMapping,
  utf16ToCodepointIndex,
} from './use-input-mapping';

describe('useInputMapping helpers', () => {
  it('converts UTF-16 offsets to Unicode codepoint indices and back with surrogate pairs', () => {
    const text = '😀e/!';
    // UTF-16 layout: [0,1]='😀', [2]='e', [3]='/', [4]='!'
    expect(utf16ToCodepointIndex(text, 0)).toBe(0);
    expect(utf16ToCodepointIndex(text, 2)).toBe(1);
    expect(utf16ToCodepointIndex(text, 4)).toBe(3);

    expect(codepointToUtf16Index(text, 0)).toBe(0);
    expect(codepointToUtf16Index(text, 1)).toBe(2);
    expect(codepointToUtf16Index(text, 3)).toBe(4);
  });

  it('inserts accented characters at arbitrary caret selections', () => {
    expect(insertAtCaret('cafe', 3, 4, 'é')).toEqual({ text: 'café', cursor: 4 });
    expect(insertAtCaret('😀ns', 2, 2, 'é')).toEqual({ text: '😀éns', cursor: 3 });
  });

  it('applies French compose suffix expansion at UTF-16 caret offset after surrogate pairs', () => {
    const { applyAt, accentCharacters, legendPairs } = useInputMapping('fr-FR');

    expect(accentCharacters.value).toContain('é');
    expect(accentCharacters.value).toContain('ç');
    expect(legendPairs.value.some(([trigger, value]) => trigger === 'e/' && value === 'é')).toBe(
      true,
    );
    expect(legendPairs.value.some(([trigger]) => trigger === 'E/')).toBe(false);

    // Cursor right after 'e/' (UTF-16 index 4) with emoji prefix
    const result = applyAt('😀e/!', 4);
    expect(result).toEqual({ text: '😀é!', cursor: 3, changed: true });

    const unchanged = applyAt('hello', 5);
    expect(unchanged).toEqual({ text: 'hello', cursor: 5, changed: false });
  });
});
