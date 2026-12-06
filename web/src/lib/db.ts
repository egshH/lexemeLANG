import "server-only";
import { Pool, type PoolClient, type QueryResultRow } from "pg";

const shared = globalThis as typeof globalThis & { lexemePool?: Pool };
export const databaseReady = () => Boolean(process.env.DATABASE_URL);

function pool() {
  if (!databaseReady()) throw new Error("DATABASE_URL is missing");
  return shared.lexemePool ??= new Pool({
    connectionString: process.env.DATABASE_URL,
    max: 10,
    connectionTimeoutMillis: 5000,
    statement_timeout: 10000,
  });
}

export async function rows<T extends QueryResultRow>(sql: string, values: readonly unknown[] = [], client?: PoolClient): Promise<T[]> {
  return (await (client ?? pool()).query<T>(sql, [...values])).rows;
}

export async function transaction<T>(work: (client: PoolClient) => Promise<T>) {
  const client = await pool().connect();
  try {
    await client.query("BEGIN");
    const result = await work(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function setting(key: string, client?: PoolClient) {
  return (await rows<{ value: unknown }>("SELECT value FROM lexeme.site_settings WHERE key = $1", [key], client))[0]?.value;
}

export async function audit(client: PoolClient, actor: string, event: string, entity: string, id: string) {
  await rows("INSERT INTO lexeme.audit_events (actor_user_id,event_type,entity_type,entity_id) VALUES ($1,$2,$3,$4)", [actor,event,entity,id], client);
}

export class InputError extends Error {}
