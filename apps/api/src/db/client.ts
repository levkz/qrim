import { type NodePgDatabase, drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema';

export type Database = NodePgDatabase<typeof schema>;
export type Transaction = Parameters<Parameters<Database['transaction']>[0]>[0];

export type DbConnection = {
  db: Database;
  pool: Pool;
};

/**
 * Creates a PostgreSQL connection pool and Drizzle ORM instance with snake_case column mapping.
 */
export function createDb(databaseUrl: string): DbConnection {
  const pool = new Pool({ connectionString: databaseUrl });
  const db = drizzle(pool, { schema, casing: 'snake_case' });
  return { db, pool };
}
