import { z } from 'zod';

/** Cursor-based pagination query parameters. */
export const CursorQuerySchema = z.object({
  cursor: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

export type CursorQuery = z.infer<typeof CursorQuerySchema>;

/** Create a Zod schema for a cursor-paginated response page. */
export function createCursorPageSchema<T extends z.ZodTypeAny>(
  itemSchema: T,
): z.ZodObject<{
  items: z.ZodArray<T>;
  nextCursor: z.ZodNullable<z.ZodString>;
}> {
  return z.object({
    items: z.array(itemSchema),
    nextCursor: z.string().nullable(),
  });
}
