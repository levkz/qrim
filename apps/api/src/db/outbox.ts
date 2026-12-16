import { createId } from '@qrim/shared';
import { jsonb, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import type { Database, Transaction } from './client';

export const outboxEvents = pgTable('outbox_events', {
  id: uuid().primaryKey(),
  eventType: text().notNull(),
  aggregateId: text().notNull(),
  payload: jsonb().$type<Record<string, unknown>>().notNull(),
  createdAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
  processedAt: timestamp({ withTimezone: true }),
});

export type OutboxEventInput = {
  eventType: string;
  aggregateId: string;
  payload: Record<string, unknown>;
};

/**
 * Appends a domain event to the transactional outbox inside the caller's DB transaction.
 */
export async function writeOutboxEvent(
  tx: Database | Transaction,
  event: OutboxEventInput,
): Promise<string> {
  const id = createId();
  await tx.insert(outboxEvents).values({
    id,
    eventType: event.eventType,
    aggregateId: event.aggregateId,
    payload: event.payload,
  });
  return id;
}
