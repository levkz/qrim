import { BUILTIN_MAPPINGS, type InputMappingRules, resolveMappings } from '@qrim/input-mapping';
import type { InputMappingResponse } from '@qrim/shared';

export interface InputService {
  getMappings(language: string): InputMappingResponse;
}

/**
 * Resolves layered compose trigger mappings for a BCP-47 language code.
 * Layers are applied from broadest base language (`fr`) to exact tag (`fr-CA`) when present.
 */
export function createInputService(): InputService {
  return {
    getMappings(language: string): InputMappingResponse {
      const normalized = language.trim();
      const lower = normalized.toLowerCase();
      const base = lower.split('-')[0] ?? lower;

      const layersApplied: string[] = [];
      const layers: InputMappingRules[] = [];

      const baseRules = BUILTIN_MAPPINGS[base];
      if (baseRules) {
        layersApplied.push(`builtin:${base}`);
        layers.push(baseRules);
      }

      if (lower !== base) {
        const exactRules = BUILTIN_MAPPINGS[lower];
        if (exactRules) {
          layersApplied.push(`builtin:${lower}`);
          layers.push(exactRules);
        }
      }

      const resolved = resolveMappings(...layers);
      const pairs = resolved.pairs().map(([k, v]) => [k, v] as [string, string]);
      const rules: Record<string, string> = {};
      for (const [k, v] of pairs) {
        rules[k] = v;
      }

      return {
        language: normalized,
        rules,
        pairs,
        layersApplied,
      };
    },
  };
}
