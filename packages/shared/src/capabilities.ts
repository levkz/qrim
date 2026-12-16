import { z } from 'zod';

/** Runtime capabilities exposed by the Qrim API server. */
export const ServerCapabilitiesSchema = z.object({
  version: z.string(),
  apiVersion: z.string(),
  modules: z.array(z.string()),
  aiModes: z.array(z.string()),
  pluginApiVersion: z.string(),
  maxBatchReviews: z.number().int().positive(),
});

export type ServerCapabilities = z.infer<typeof ServerCapabilitiesSchema>;
