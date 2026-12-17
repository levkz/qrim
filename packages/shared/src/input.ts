import { z } from 'zod';

/** Query parameters for resolving layered input compose mappings. */
export const InputMappingQuerySchema = z.object({
  language: z.string().trim().min(1).max(32).default('fr'),
});

export type InputMappingQuery = z.infer<typeof InputMappingQuerySchema>;

/** Resolved compose trigger mapping dictionary and ordered pair list. */
export const InputMappingResponseSchema = z.object({
  language: z.string(),
  rules: z.record(z.string(), z.string()),
  pairs: z.array(z.tuple([z.string(), z.string()])),
  layersApplied: z.array(z.string()),
});

export type InputMappingResponse = z.infer<typeof InputMappingResponseSchema>;
