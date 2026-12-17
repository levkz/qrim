import { describe, expect, test } from 'bun:test';
import { createInputService } from './service';

describe('InputService', () => {
  const service = createInputService();

  test('resolves built-in French compose mappings', () => {
    const res = service.getMappings('fr');
    expect(res.language).toBe('fr');
    expect(res.layersApplied).toEqual(['builtin:fr']);
    expect(res.rules['e/']).toBe('é');
    expect(res.pairs.length).toBeGreaterThan(10);
  });

  test('resolves regional variant fr-CA via base language layer', () => {
    const res = service.getMappings('fr-CA');
    expect(res.language).toBe('fr-CA');
    expect(res.layersApplied).toEqual(['builtin:fr']);
    expect(res.rules['c,']).toBe('ç');
  });

  test('returns empty rules for language without built-in mappings', () => {
    const res = service.getMappings('ja');
    expect(res.layersApplied).toEqual([]);
    expect(res.pairs).toEqual([]);
    expect(res.rules).toEqual({});
  });
});
